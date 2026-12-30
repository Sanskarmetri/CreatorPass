import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { WatchSession } from '@creatorpass/shared';
import { DEFAULT_DEMO_SETTINGS } from '@/data/demoSessions';
import { DashboardProvider } from '@/context/DashboardContext';
import type { DashboardDataAdapter } from '@/lib/dataAdapter';
import { AppRoutes } from '@/App';

function renderAt(route: string, adapter?: DashboardDataAdapter) {
  return render(
    <DashboardProvider adapter={adapter}>
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </DashboardProvider>,
  );
}

describe('CreatorPass Dashboard', () => {
  it('renders Overview with clearly labeled Demo Data banner and summary metrics', () => {
    renderAt('/');
    expect(screen.getByText('SAMPLE DEMO DATA')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('Time Watched')).toBeInTheDocument();
    expect(screen.getByText('Top Channels')).toBeInTheDocument();
  });

  it('filters Viewing History by search query and supports deleting a session', () => {
    renderAt('/history');
    expect(screen.getByRole('heading', { name: 'Viewing History' })).toBeInTheDocument();

    const search = screen.getByLabelText('Search viewing history');
    fireEvent.change(search, { target: { value: 'Lithium-Sulfur' } });
    expect(screen.getByText(/1 videos/i)).toBeInTheDocument();

    const deleteBtn = screen.getByRole('button', {
      name: /Remove Why Lithium-Sulfur Batteries Keep Getting Delayed from history/i,
    });
    fireEvent.click(deleteBtn);
    expect(screen.getByText(/0 videos/i)).toBeInTheDocument();
  });

  it('renders Channels with drill-down report, Videos, Monthly Reports, and Settings routes', () => {
    const ch = renderAt('/channels');
    expect(screen.getByRole('heading', { name: 'Channels' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('ByteCraft Systems'));
    expect(screen.getByText(/ByteCraft Systems — Channel Report/i)).toBeInTheDocument();
    ch.unmount();

    const vid = renderAt('/videos');
    expect(screen.getByRole('heading', { name: 'Videos' })).toBeInTheDocument();
    vid.unmount();

    const rep = renderAt('/reports');
    expect(screen.getByRole('heading', { name: 'Monthly Reports' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export Month CSV/i })).toBeInTheDocument();
    rep.unmount();

    const creator = renderAt('/creator');
    expect(screen.getByRole('heading', { name: 'Creator Portal' })).toBeInTheDocument();
    expect(screen.getByText('Preview, not enabled')).toBeInTheDocument();
    creator.unmount();

    renderAt('/settings');
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download CSV/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download JSON/i })).toBeInTheDocument();
    expect(screen.getByText(/Cloud Sync \(Optional\)/i)).toBeInTheDocument();
  });

  it('supports toggling consent, previewing channel sharing, and 2-step clearing/restoring demo data in Privacy & Permissions', () => {
    renderAt('/privacy');
    expect(screen.getByText(/Share With a Creator/i)).toBeInTheDocument();
    expect(screen.getByText(/Never shared: your email, password/i)).toBeInTheDocument();
    const trackingSwitch = screen.getByRole('switch', {
      name: /Turn on YouTube watch tracking/i,
    });
    expect(trackingSwitch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(trackingSwitch);
    expect(trackingSwitch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Clear Demo Data/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));
    expect(screen.getByRole('button', { name: /Restore Demo Data/i })).toBeEnabled();
  });

  it('shows Title unavailable plus the video ID in Overview, History, and Videos when the title snapshot is missing', async () => {
    const missingSession: WatchSession = {
      id: 'sess-missing',
      videoId: 'vidMissing1',
      channelKey: '@MissingChannel',
      title: null,
      channelName: null,
      category: 'Engineering',
      contentType: 'video',
      startedAt: '2026-12-01T10:00:00.000Z',
      endedAt: '2026-12-01T10:10:00.000Z',
      activeWatchMs: 600_000,
      mediaProgressMs: 600_000,
      videoDurationSec: 900,
      playbackRateAvg: 1,
      status: 'completed',
      isDemoData: false,
    };
    const adapter: DashboardDataAdapter = {
      mode: 'extension',
      async loadSessions() {
        return [missingSession];
      },
      async loadSettings() {
        return { ...DEFAULT_DEMO_SETTINGS };
      },
      async saveSettings(patch) {
        return { ...DEFAULT_DEMO_SETTINGS, ...patch };
      },
      async deleteSession() {},
      async clearAllData() {},
    };

    const overview = renderAt('/', adapter);
    expect((await screen.findAllByText('Title unavailable (vidMissing1)')).length).toBeGreaterThan(0);
    overview.unmount();

    const history = renderAt('/history', adapter);
    expect((await screen.findAllByText('Title unavailable (vidMissing1)')).length).toBeGreaterThan(0);
    expect(
      screen.getByRole('button', {
        name: /Remove Title unavailable \(vidMissing1\) from history/i,
      }),
    ).toBeInTheDocument();
    history.unmount();

    const videos = renderAt('/videos', adapter);
    expect((await screen.findAllByText('Title unavailable (vidMissing1)')).length).toBeGreaterThan(0);
    videos.unmount();
  });
});
