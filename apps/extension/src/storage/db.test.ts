import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { METADATA_CACHE_TTL_MS, type WatchSession } from '@creatorpass/shared';
import {
  clearAllLocalData,
  deleteWatchSession,
  getCachedMetadata,
  listWatchSessions,
  pruneExpiredSessions,
  putCachedMetadata,
  recoverDanglingSessions,
  resetDbConnectionForTest,
  upsertWatchSession,
} from './db.js';

const baseSession: WatchSession = {
  id: 'sess-db-1',
  videoId: 'vidXYZ123',
  channelKey: '@SampleCreator',
  title: 'Testing IndexedDB Recovery',
  channelName: 'Sample Creator',
  category: 'General',
  contentType: 'video',
  startedAt: '2026-12-10T04:00:00.000Z',
  endedAt: '2026-12-10T04:05:00.000Z',
  activeWatchMs: 300_000,
  mediaProgressMs: 300_000,
  videoDurationSec: 600,
  playbackRateAvg: 1,
  status: 'active',
  isDemoData: false,
};

afterEach(async () => {
  await clearAllLocalData();
  await resetDbConnectionForTest();
});

describe('Extension IndexedDB storage', () => {
  it('upserts sessions without duplicating by ID and recovers dangling active sessions', async () => {
    await upsertWatchSession(baseSession);
    await upsertWatchSession({ ...baseSession, activeWatchMs: 310_000 });

    const before = await listWatchSessions();
    expect(before).toHaveLength(1);
    expect(before[0]?.activeWatchMs).toBe(310_000);
    expect(before[0]?.status).toBe('active');

    const recovered = await recoverDanglingSessions();
    expect(recovered).toBe(1);

    const after = await listWatchSessions();
    expect(after[0]?.status).toBe('recovered');
  });

  it('enforces the 30-day TTL on cached YouTube metadata', async () => {
    const startMs = 1_700_000_000_000;
    await putCachedMetadata(
      {
        videoId: 'vidTTL123',
        title: 'Cached Title',
        channelName: 'Cached Creator',
        channelKey: '@CachedCreator',
        channelHandle: '@CachedCreator',
      },
      startMs,
    );

    const fresh = await getCachedMetadata('vidTTL123', startMs + 1000);
    expect(fresh?.title).toBe('Cached Title');

    const expired = await getCachedMetadata('vidTTL123', startMs + METADATA_CACHE_TTL_MS + 1);
    expect(expired).toBeNull();
  });

  it('deletes individual sessions and prunes sessions older than retentionDays', async () => {
    await upsertWatchSession({
      ...baseSession,
      id: 'old-sess',
      startedAt: '2026-01-01T00:00:00.000Z',
    });
    await upsertWatchSession({
      ...baseSession,
      id: 'recent-sess',
      startedAt: '2026-12-15T00:00:00.000Z',
    });

    const pruned = await pruneExpiredSessions(30, Date.UTC(2026, 11, 18, 0, 0, 0));
    expect(pruned).toBe(1);

    let remaining = await listWatchSessions();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe('recent-sess');

    await deleteWatchSession('recent-sess');
    remaining = await listWatchSessions();
    expect(remaining).toHaveLength(0);
  });
});
