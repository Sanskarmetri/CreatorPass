import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SCHEMA_DDL, type AppDatabase } from './db/bootstrap.js';
import * as schema from './db/schema.js';
import type { CreatorChannelVerifier } from './services/creatorVerifier.js';

const defaultThreshold = 5;

const testVerifier: CreatorChannelVerifier = {
  async verifyWithOAuthToken(token: string) {
    if (token === 'oauth-token-creator-one') {
      return {
        channelId: 'UC_CREATOR_1',
        channelHandle: '@CreatorOne',
        channelTitle: 'Creator One',
        verificationMethod: 'youtube_oauth',
      };
    }
    return null;
  },
};

function makeSession(
  id: string,
  viewerIndex: number,
  videoId: string,
  title: string,
  watchMs: number,
) {
  const day = String((viewerIndex % 20) + 1).padStart(2, '0');
  return {
    id,
    videoId,
    channelKey: '@CreatorOne',
    title,
    channelName: 'Creator One',
    channelHandle: '@CreatorOne',
    category: 'Engineering',
    contentType: 'video',
    startedAt: `2026-12-${day}T10:00:00.000Z`,
    endedAt: `2026-12-${day}T10:10:00.000Z`,
    activeWatchMs: watchMs,
    mediaProgressMs: watchMs,
    videoDurationSec: 900,
    playbackRateAvg: 1,
    status: 'completed',
    isDemoData: false,
  };
}

async function registerUser(
  app: ReturnType<typeof createApp>,
  email: string,
  displayName: string,
): Promise<string> {
  const res = await request(app).post('/api/auth/register').send({
    email,
    password: 'StrongPassword123!',
    displayName,
  });
  expect(res.status).toBe(201);
  return res.body.token as string;
}

async function grantChannel(
  app: ReturnType<typeof createApp>,
  viewerToken: string,
  scopeLevel: 'aggregate_only' | 'session_summary' = 'session_summary',
): Promise<string> {
  const res = await request(app)
    .post('/api/sharing/grants')
    .set('Authorization', `Bearer ${viewerToken}`)
    .send({
      channelId: '@CreatorOne',
      channelTitle: 'Creator One',
      scopeLevel,
    });
  expect(res.status).toBe(201);
  return res.body.grant.id as string;
}

describe('Creator analytics minimum viewer threshold', () => {
  let app: ReturnType<typeof createApp>;
  let client: PGlite;
  let creatorToken: string;

  beforeEach(async () => {
    client = new PGlite();
    await client.exec(SCHEMA_DDL);
    const db = drizzle(client, { schema }) as unknown as AppDatabase;
    // Omit creatorMinViewers to exercise the documented default threshold of 5.
    app = createApp({
      db,
      jwtSecret: 'test-secret-key-at-least-32-chars-long',
      nodeEnv: 'test',
      enableRateLimit: false,
      creatorVerifier: testVerifier,
      creatorSharingEnabled: true,
    });

    creatorToken = await registerUser(app, 'creator@example.com', 'Creator One');
    const verifyRes = await request(app)
      .post('/api/creator/verify')
      .set('Authorization', `Bearer ${creatorToken}`)
      .send({ oauthAccessToken: 'oauth-token-creator-one' });
    expect(verifyRes.status).toBe(201);
  });

  afterEach(async () => {
    await client.close();
  });

  async function seedViewersWithSessions(count: number): Promise<string[]> {
    const tokens: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const token = await registerUser(app, `viewer${i}@example.com`, `Viewer ${i}`);
      const sessions = [makeSession(`shared-${i}`, i, 'vidShared01', 'Shared Video', 60_000)];
      if (i < count - 1) {
        sessions.push(
          makeSession(`partial-${i}`, i, 'vidPartial1', 'Almost Threshold Video', 30_000),
        );
      }
      const syncRes = await request(app)
        .post('/api/sessions/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ sessions });
      expect(syncRes.status).toBe(200);
      tokens.push(token);
    }
    return tokens;
  }

  it('suppresses analytics for 1 viewer and threshold-1 viewers without leaking counts or data', async () => {
    const viewers = await seedViewersWithSessions(defaultThreshold);

    await grantChannel(app, viewers[0]!);
    const oneViewer = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorToken}`);
    expect(oneViewer.status).toBe(200);
    expect(oneViewer.body.suppressed).toBe(true);
    expect(oneViewer.body.threshold).toBe(defaultThreshold);
    expect(oneViewer.body.contributingViewers).toBe(`fewer than ${defaultThreshold}`);
    expect(oneViewer.body.activeGrantCount).toBeUndefined();
    expect(oneViewer.body.totalSharedWatchMs).toBeUndefined();
    expect(oneViewer.body.totalSharedSessions).toBeUndefined();
    expect(oneViewer.body.topVideos).toBeUndefined();
    expect(JSON.stringify(oneViewer.body)).not.toContain('Shared Video');

    for (let i = 1; i < defaultThreshold - 1; i += 1) {
      await grantChannel(app, viewers[i]!);
    }
    const belowThreshold = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorToken}`);
    expect(belowThreshold.status).toBe(200);
    expect(belowThreshold.body.suppressed).toBe(true);
    expect(belowThreshold.body.threshold).toBe(defaultThreshold);
    expect(belowThreshold.body.contributingViewers).toBe(`fewer than ${defaultThreshold}`);
    expect(belowThreshold.body.totalSharedWatchMs).toBeUndefined();
    expect(belowThreshold.body.totalSharedSessions).toBeUndefined();
    expect(belowThreshold.body.topVideos).toBeUndefined();
  });

  it('returns totals at exactly the threshold and hides per-video rows watched by fewer viewers', async () => {
    const viewers = await seedViewersWithSessions(defaultThreshold);
    for (const token of viewers) {
      await grantChannel(app, token);
    }

    const analytics = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.suppressed).toBe(false);
    expect(analytics.body.activeGrantCount).toBe(defaultThreshold);
    expect(analytics.body.contributingViewers).toBe(defaultThreshold);
    const expectedSessions = defaultThreshold + (defaultThreshold - 1);
    const expectedWatchMs =
      defaultThreshold * 60_000 + (defaultThreshold - 1) * 30_000;
    expect(analytics.body.totalSharedSessions).toBe(expectedSessions);
    expect(analytics.body.totalSharedWatchMs).toBe(expectedWatchMs);
    expect(analytics.body.topVideos).toHaveLength(1);
    expect(analytics.body.topVideos[0].videoId).toBe('vidShared01');
    expect(analytics.body.topVideos[0].sessionCount).toBe(defaultThreshold);
    expect(analytics.body.topVideos.some((v: { videoId: string }) => v.videoId === 'vidPartial1')).toBe(
      false,
    );
  });

  it('suppresses analytics again when a revocation drops viewers below the threshold', async () => {
    const viewers = await seedViewersWithSessions(defaultThreshold);
    const grantIds: string[] = [];
    for (const token of viewers) {
      grantIds.push(await grantChannel(app, token));
    }

    const beforeRevoke = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorToken}`);
    expect(beforeRevoke.body.suppressed).toBe(false);
    expect(beforeRevoke.body.totalSharedWatchMs).toBeGreaterThan(0);

    const revoke = await request(app)
      .post(`/api/sharing/grants/${grantIds[0]}/revoke`)
      .set('Authorization', `Bearer ${viewers[0]}`);
    expect(revoke.status).toBe(200);

    const afterRevoke = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorToken}`);
    expect(afterRevoke.status).toBe(200);
    expect(afterRevoke.body.suppressed).toBe(true);
    expect(afterRevoke.body.threshold).toBe(defaultThreshold);
    expect(afterRevoke.body.contributingViewers).toBe(`fewer than ${defaultThreshold}`);
    expect(afterRevoke.body.totalSharedWatchMs).toBeUndefined();
    expect(afterRevoke.body.totalSharedSessions).toBeUndefined();
    expect(afterRevoke.body.topVideos).toBeUndefined();
  });
});
