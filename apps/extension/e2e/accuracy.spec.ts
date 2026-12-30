import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Page,
  type Worker,
} from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionDistPath = path.resolve(__dirname, '../dist');
const mockVideo = readFileSync(path.join(__dirname, 'fixtures/mock-video.webm'));
const manifest = JSON.parse(
  readFileSync(path.join(extensionDistPath, 'manifest.json'), 'utf8'),
) as { name: string; version: string };

interface SavedSession {
  id: string;
  videoId: string;
  title: string;
  channelName: string;
  activeWatchMs: number;
  playbackRateAvg: number;
  status: string;
}

function mockWatchHtml(videoId: string): string {
  const title = `Accuracy Video ${videoId}`;
  return `<!doctype html>
    <html>
      <head><title>${title} - YouTube</title></head>
      <body>
        <ytd-watch-flexy video-id="${videoId}">
          <ytd-watch-metadata>
            <h1><yt-formatted-string>${title}</yt-formatted-string></h1>
            <ytd-channel-name><a href="/@AccuracyCreator">AccuracyCreator</a></ytd-channel-name>
          </ytd-watch-metadata>
        </ytd-watch-flexy>
        <div id="movie_player">
          <video class="html5-main-video" muted playsinline loop preload="auto" src="/mock-video.webm"></video>
        </div>
        <script>
          const video = document.querySelector('video');
          window.__play = async () => {
            if (video.readyState < 2) {
              await new Promise((resolve) => video.addEventListener('loadeddata', resolve, { once: true }));
            }
            await video.play();
          };
          window.__pause = () => video.pause();
          window.__setRate = (rate) => { video.playbackRate = rate; };
        </script>
      </body>
    </html>`;
}

async function installLocalYouTubeRoutes(context: BrowserContext): Promise<void> {
  await context.route('https://www.youtube.com/**', async (route) => {
    const reqUrl = new URL(route.request().url());

    if (reqUrl.pathname === '/mock-video.webm') {
      await route.fulfill({
        status: 200,
        contentType: 'video/webm',
        body: mockVideo,
      });
      return;
    }

    if (reqUrl.pathname === '/oembed') {
      const target = reqUrl.searchParams.get('url') ?? '';
      let videoId = 'unknown';
      try {
        videoId = new URL(target).searchParams.get('v') ?? videoId;
      } catch {
        // Keep generic metadata if the target URL is malformed.
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: `Accuracy Video ${videoId}`,
          author_name: 'AccuracyCreator',
          author_url: 'https://www.youtube.com/@AccuracyCreator',
        }),
      });
      return;
    }

    const videoId = reqUrl.searchParams.get('v') ?? 'accuracy001';
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: mockWatchHtml(videoId),
    });
  });
}

async function launchExtensionContext(): Promise<{
  context: BrowserContext;
  serviceWorker: Worker;
  extensionId: string;
}> {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${extensionDistPath}`,
      `--load-extension=${extensionDistPath}`,
    ],
  });
  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) {
    serviceWorker = await context.waitForEvent('serviceworker');
  }
  const extensionId = new URL(serviceWorker.url()).host;
  return { context, serviceWorker, extensionId };
}

async function enableTracking(context: BrowserContext, extensionId: string): Promise<void> {
  const onboardingPage = await context.newPage();
  await onboardingPage.goto(`chrome-extension://${extensionId}/onboarding.html`);
  await onboardingPage.getByRole('button', { name: /Agree & Enable Tracking/i }).click();
  await expect(onboardingPage.getByText(/Tracking is now enabled/i)).toBeVisible();
  await onboardingPage.waitForTimeout(200);
  await onboardingPage.close();
}

async function openMockWatchPage(
  context: BrowserContext,
  page: Page,
  videoId: string,
): Promise<void> {
  await page.goto(`https://www.youtube.com/watch?v=${videoId}`);
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-creatorpass-tracker') === 'ready',
  );
  await page.waitForTimeout(250);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const video = document.querySelector('video');
        if (!video || video.readyState >= 2) {
          resolve();
          return;
        }
        video.addEventListener('loadeddata', () => resolve(), { once: true });
      }),
  );
}

interface ExtensionVisibilityControl {
  setHidden: (hidden: boolean) => Promise<'hidden' | 'visible'>;
}

/**
 * Headless Chromium keeps all tabs "visible" even after bringToFront, so we patch the
 * content script's isolated-world `document.visibilityState` through CDP for this test.
 */
async function attachExtensionVisibilityControl(
  context: BrowserContext,
  page: Page,
): Promise<ExtensionVisibilityControl> {
  const cdp = await context.newCDPSession(page);
  const contexts: Array<{ id: number; name: string; origin: string }> = [];
  cdp.on('Runtime.executionContextCreated', ({ context: execContext }) => {
    contexts.push({
      id: execContext.id,
      name: execContext.name,
      origin: execContext.origin,
    });
  });
  await cdp.send('Runtime.enable');

  return {
    async setHidden(hidden: boolean) {
      const deadline = Date.now() + 5000;
      let extensionContext = contexts.find(
        (ctx) => ctx.name === manifest.name && ctx.origin.startsWith('chrome-extension://'),
      );
      while (!extensionContext && Date.now() < deadline) {
        await page.waitForTimeout(50);
        extensionContext = contexts.find(
          (ctx) => ctx.name === manifest.name && ctx.origin.startsWith('chrome-extension://'),
        );
      }
      if (!extensionContext) {
        throw new Error('CreatorPass content-script execution context not found');
      }

      const expression = `(() => {
        if (!globalThis.__cpAccuracyVisibility) {
          globalThis.__cpAccuracyVisibility = { hidden: false };
          Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            get: () => (globalThis.__cpAccuracyVisibility.hidden ? 'hidden' : 'visible'),
          });
          Object.defineProperty(document, 'hidden', {
            configurable: true,
            get: () => globalThis.__cpAccuracyVisibility.hidden,
          });
        }
        globalThis.__cpAccuracyVisibility.hidden = ${hidden ? 'true' : 'false'};
        document.dispatchEvent(new Event('visibilitychange'));
        return document.visibilityState;
      })()`;
      const result = await cdp.send('Runtime.evaluate', {
        contextId: extensionContext.id,
        expression,
        returnByValue: true,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.text);
      }
      return result.result.value as 'hidden' | 'visible';
    },
  };
}

async function readSavedSessions(serviceWorker: Worker): Promise<SavedSession[]> {
  return serviceWorker.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('creatorpass_local_v1', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return new Promise<SavedSession[]>((resolve, reject) => {
      const tx = db.transaction('watch_sessions', 'readonly');
      const req = tx.objectStore('watch_sessions').getAll();
      req.onsuccess = () => resolve(req.result as SavedSession[]);
      req.onerror = () => reject(req.error);
    });
  });
}

async function finalizeActiveSession(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new Event('yt-navigate-start')));
}

async function waitForCompletedSession(
  serviceWorker: Worker,
  videoId: string,
): Promise<SavedSession> {
  await expect
    .poll(
      async () => {
        const sessions = await readSavedSessions(serviceWorker);
        return sessions.find((s) => s.videoId === videoId && s.status === 'completed')?.status;
      },
      { timeout: 8000 },
    )
    .toBe('completed');

  const sessions = await readSavedSessions(serviceWorker);
  const session = sessions.find((s) => s.videoId === videoId && s.status === 'completed');
  expect(session).toBeDefined();
  return session!;
}

test('real HTML5 video accuracy: play, pause, 2x speed, and hidden tab stay within 1.5s of wall time', async () => {
  const { context, serviceWorker, extensionId } = await launchExtensionContext();
  try {
    await installLocalYouTubeRoutes(context);
    await enableTracking(context, extensionId);

    const page = await context.newPage();
    const visibility = await attachExtensionVisibilityControl(context, page);
    await openMockWatchPage(context, page, 'accuracy001');

    // 1x playback for ~2.0s
    await page.evaluate(() => (window as unknown as { __play: () => Promise<void> }).__play());
    await page.waitForTimeout(2000);
    // Paused for ~1.2s (must not count)
    await page.evaluate(() => (window as unknown as { __pause: () => void }).__pause());
    await page.waitForTimeout(1200);
    // 2x playback for ~2.0s (wall time must count, not media time)
    await page.evaluate(() => (window as unknown as { __setRate: (rate: number) => void }).__setRate(2));
    await page.evaluate(() => (window as unknown as { __play: () => Promise<void> }).__play());
    await page.waitForTimeout(2000);
    // Hidden tab for ~1.5s while playing (must not count with pauseWhenTabHidden=true)
    expect(await visibility.setHidden(true)).toBe('hidden');
    await page.waitForTimeout(1500);
    expect(await visibility.setHidden(false)).toBe('visible');
    // Visible 2x playback for ~0.8s
    await page.waitForTimeout(800);
    await page.evaluate(() => (window as unknown as { __pause: () => void }).__pause());
    await finalizeActiveSession(page);

    const session = await waitForCompletedSession(serviceWorker, 'accuracy001');
    const expectedActiveMs = 2000 + 2000 + 800;
    expect(Math.abs(session.activeWatchMs - expectedActiveMs)).toBeLessThanOrEqual(1500);
    expect(session.title).toBe('Accuracy Video accuracy001');
    expect(session.channelName).toBe('AccuracyCreator');
    expect(session.playbackRateAvg).toBeGreaterThan(1);
  } finally {
    await context.close();
  }
});

test('two tabs playing at once are both recorded (current behavior: counted twice)', async () => {
  const { context, serviceWorker, extensionId } = await launchExtensionContext();
  try {
    await installLocalYouTubeRoutes(context);
    await enableTracking(context, extensionId);

    const pageA = await context.newPage();
    const pageB = await context.newPage();
    await Promise.all([
      openMockWatchPage(context, pageA, 'vidTabOne01'),
      openMockWatchPage(context, pageB, 'vidTabTwo02'),
    ]);

    await Promise.all([
      pageA.evaluate(() => (window as unknown as { __play: () => Promise<void> }).__play()),
      pageB.evaluate(() => (window as unknown as { __play: () => Promise<void> }).__play()),
    ]);
    await Promise.all([pageA.waitForTimeout(2000), pageB.waitForTimeout(2000)]);
    await Promise.all([
      pageA.evaluate(() => (window as unknown as { __pause: () => void }).__pause()),
      pageB.evaluate(() => (window as unknown as { __pause: () => void }).__pause()),
    ]);
    await Promise.all([finalizeActiveSession(pageA), finalizeActiveSession(pageB)]);

    await expect
      .poll(
        async () => {
          const sessions = await readSavedSessions(serviceWorker);
          const a = sessions.find((s) => s.videoId === 'vidTabOne01' && s.status === 'completed');
          const b = sessions.find((s) => s.videoId === 'vidTabTwo02' && s.status === 'completed');
          return Boolean(a && b);
        },
        { timeout: 8000 },
      )
      .toBe(true);

    const sessions = await readSavedSessions(serviceWorker);
    const sessionA = sessions.find(
      (s) => s.videoId === 'vidTabOne01' && s.status === 'completed',
    );
    const sessionB = sessions.find(
      (s) => s.videoId === 'vidTabTwo02' && s.status === 'completed',
    );
    expect(sessionA).toBeDefined();
    expect(sessionB).toBeDefined();
    expect(Math.abs(sessionA!.activeWatchMs - 2000)).toBeLessThanOrEqual(1500);
    expect(Math.abs(sessionB!.activeWatchMs - 2000)).toBeLessThanOrEqual(1500);

    // Current behavior: each tab runs its own tracker, so concurrent playback is counted twice.
    const combinedMs = sessionA!.activeWatchMs + sessionB!.activeWatchMs;
    expect(Math.abs(combinedMs - 4000)).toBeLessThanOrEqual(1500);
  } finally {
    await context.close();
  }
});
