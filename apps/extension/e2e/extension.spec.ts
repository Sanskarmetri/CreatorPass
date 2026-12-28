import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionDistPath = path.resolve(__dirname, '../dist');

test('MV3 extension enforces explicit consent, tracks mock YouTube playback, excludes ads, and displays saved sessions in Popup', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${extensionDistPath}`,
      `--load-extension=${extensionDistPath}`,
    ],
  });

  try {
    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent('serviceworker');
    }
    const extensionId = new URL(serviceWorker.url()).host;

    // Mock YouTube watch page & official oEmbed endpoint so no real network hits YouTube
    await context.route('https://www.youtube.com/**', async (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.includes('/oembed')) {
        const isSecond = reqUrl.includes('vidMock0002');
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(
            isSecond
              ? {
                  title: 'Second Creator Deep Dive',
                  author_name: 'SecondCreator',
                  author_url: 'https://www.youtube.com/@SecondCreator',
                }
              : {
                  title: 'Mock Architecture Lesson',
                  author_name: 'MockCreator',
                  author_url: 'https://www.youtube.com/@MockCreator',
                },
          ),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
          <html>
            <head><title>(1) Mock Architecture Lesson - YouTube</title></head>
            <body>
              <ytd-watch-flexy video-id="preConsent1">
                <ytd-watch-metadata>
                  <h1><yt-formatted-string>Pre Consent Video</yt-formatted-string></h1>
                  <ytd-channel-name><a href="/@PreConsent">PreConsent</a></ytd-channel-name>
                </ytd-watch-metadata>
              </ytd-watch-flexy>
              <div id="movie_player">
                <video class="html5-main-video" muted playsinline></video>
              </div>
              <script>
                const video = document.querySelector('video');
                const canvas = document.createElement('canvas');
                canvas.width = 64;
                canvas.height = 36;
                const ctx2d = canvas.getContext('2d');
                ctx2d.fillStyle = '#111';
                ctx2d.fillRect(0, 0, 64, 36);
                video.srcObject = canvas.captureStream(10);
                window.__mockPlay = async () => { await video.play(); };
                window.__mockPause = () => { video.pause(); };
                window.__mockSetAd = (on) => {
                  const p = document.getElementById('movie_player');
                  p.classList.toggle('ad-showing', on);
                };
                window.__mockSpaNavigate = (videoId, title, updateFlexyDom = true) => {
                  window.dispatchEvent(new Event('yt-navigate-start'));
                  history.pushState({}, '', '/watch?v=' + videoId);
                  if (updateFlexyDom) {
                    const flexy = document.querySelector('ytd-watch-flexy');
                    flexy.setAttribute('video-id', videoId);
                    flexy.querySelector('h1 yt-formatted-string').textContent = title;
                    document.title = title + ' - YouTube';
                  }
                  window.dispatchEvent(new Event('yt-navigate-finish'));
                };
              </script>
            </body>
          </html>`,
      });
    });

    const onboardingPage = await context.newPage();
    await onboardingPage.goto(`chrome-extension://${extensionId}/onboarding.html`);
    await expect(onboardingPage.getByText('Prominent Privacy Disclosure')).toBeVisible();

    // Visit YouTube BEFORE consent -> must record 0 sessions
    const ytPage = await context.newPage();
    await ytPage.goto('https://www.youtube.com/watch?v=preConsent1');
    await ytPage.evaluate(() => (window as unknown as { __mockPlay: () => Promise<void> }).__mockPlay());
    await ytPage.waitForTimeout(1500);

    const popupBefore = await context.newPage();
    await popupBefore.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popupBefore.getByText('Consent required before tracking')).toBeVisible();
    await expect(popupBefore.getByText('0s')).toBeVisible();
    await popupBefore.close();

    // 2. Grant explicit consent on Onboarding page
    await onboardingPage.getByRole('button', { name: /Agree & Enable Tracking/i }).click();
    await expect(onboardingPage.getByText(/Tracking is now enabled/i)).toBeVisible();

    // 3. Bring YouTube tab to front, navigate to Video 1 and play for ~2.3s, then show an ad for ~1.5s, then SPA navigate to Video 2
    await ytPage.bringToFront();
    await ytPage.evaluate(() =>
      (window as unknown as { __mockSpaNavigate: (id: string, title: string) => void }).__mockSpaNavigate(
        'vidMock0001',
        'Mock Architecture Lesson',
      ),
    );
    await ytPage.evaluate(() => (window as unknown as { __mockPlay: () => Promise<void> }).__mockPlay());
    await ytPage.waitForTimeout(2300);

    // Ad plays for 1.5s -> must be excluded from activeWatchMs
    await ytPage.evaluate(() => (window as unknown as { __mockSetAd: (on: boolean) => void }).__mockSetAd(true));
    await ytPage.waitForTimeout(1500);
    await ytPage.evaluate(() => (window as unknown as { __mockSetAd: (on: boolean) => void }).__mockSetAd(false));
    await ytPage.evaluate(() => (window as unknown as { __mockPause: () => void }).__mockPause());

    // Navigate to Video 2 with STALE DOM from Video 1 (updateFlexyDom=false) and play ~1.5s
    await ytPage.evaluate(() =>
      (
        window as unknown as {
          __mockSpaNavigate: (id: string, title: string, updateDom?: boolean) => void;
        }
      ).__mockSpaNavigate('vidMock0002', 'Second Creator Deep Dive', false),
    );
    await ytPage.evaluate(() => (window as unknown as { __mockPlay: () => Promise<void> }).__mockPlay());
    await ytPage.waitForTimeout(1500);
    await ytPage.evaluate(() => (window as unknown as { __mockPause: () => void }).__mockPause());
    await ytPage.evaluate(() =>
      (window as unknown as { __mockSpaNavigate: (id: string, title: string) => void }).__mockSpaNavigate(
        'vidMock0003',
        'Third Video',
      ),
    );
    await ytPage.waitForTimeout(300);

    // 4. Verify IndexedDB sessions separated cleanly across creators and ad time was excluded
    const savedSessions = await serviceWorker.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('creatorpass_local_v1', 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return new Promise<
        Array<{ videoId: string; title: string; channelName: string; activeWatchMs: number; status: string }>
      >((resolve, reject) => {
        const tx = db.transaction('watch_sessions', 'readonly');
        const req = tx.objectStore('watch_sessions').getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    });

    const vid1 = savedSessions.find((s) => s.videoId === 'vidMock0001');
    const vid2 = savedSessions.find((s) => s.videoId === 'vidMock0002');
    expect(vid1).toBeDefined();
    expect(vid1?.title).toBe('Mock Architecture Lesson');
    expect(vid1?.channelName).toBe('MockCreator');
    expect(vid1?.status).toBe('completed');
    expect(vid1?.activeWatchMs).toBeGreaterThanOrEqual(1800);
    expect(vid1?.activeWatchMs).toBeLessThan(3000);

    expect(vid2).toBeDefined();
    expect(vid2?.title).toBe('Second Creator Deep Dive');
    expect(vid2?.channelName).toBe('SecondCreator');

    const popupAfter = await context.newPage();
    await popupAfter.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popupAfter.getByText('Tracking is On')).toBeVisible();
    await expect(popupAfter.getByText('Mock Architecture Lesson')).toBeVisible({ timeout: 8000 });
    await expect(popupAfter.getByText('MockCreator')).toBeVisible();

    // 5. Open bundled Personal Dashboard (Phase 3) and verify real IndexedDB analytics + deletion
    const [dashboardPage] = await Promise.all([
      context.waitForEvent('page'),
      popupAfter.getByRole('button', { name: /Open Full Dashboard/i }).click(),
    ]);
    await dashboardPage.waitForLoadState('domcontentloaded');
    await expect(dashboardPage.getByText('Local YouTube vault')).toBeVisible({ timeout: 8000 });
    await expect(dashboardPage.getByText('SAMPLE DEMO DATA')).toHaveCount(0);
    await expect(dashboardPage.getByText('Mock Architecture Lesson').first()).toBeVisible();
    await expect(dashboardPage.getByText('MockCreator').first()).toBeVisible();

    // Navigate to Channels and open Channel Report
    await dashboardPage.getByRole('link', { name: 'Channels' }).click();
    await expect(dashboardPage.getByRole('heading', { name: 'Channels' })).toBeVisible();
    await dashboardPage.getByRole('cell', { name: 'MockCreator' }).click();
    await expect(dashboardPage.getByText(/MockCreator — Channel Report/i)).toBeVisible();

    // Navigate to Viewing History and delete only the first session
    await dashboardPage.getByRole('link', { name: 'Viewing History' }).click();
    await dashboardPage
      .getByRole('button', { name: /Remove Mock Architecture Lesson from history/i })
      .click();
    await expect(dashboardPage.getByText('Mock Architecture Lesson')).toHaveCount(0);
    await expect(dashboardPage.getByText('Second Creator Deep Dive')).toBeVisible();
  } finally {
    await context.close();
  }
});
