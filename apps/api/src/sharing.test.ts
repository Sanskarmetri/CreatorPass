import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SCHEMA_DDL, type AppDatabase } from './db/bootstrap.js';
import * as schema from './db/schema.js';
import type { CreatorChannelVerifier } from './services/creatorVerifier.js';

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
    if (token === 'oauth-token-creator-two') {
      return {
        channelId: 'UC_CREATOR_2',
        channelHandle: '@CreatorTwo',
        channelTitle: 'Creator Two',
        verificationMethod: 'youtube_oauth',
      };
    }
    return null;
  },
};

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

describe('CreatorPass Phase 5 Creator Sharing & Backend Authorization', () => {
  let app: ReturnType<typeof createApp>;
  let client: PGlite;

  beforeEach(async () => {
    client = new PGlite();
    await client.exec(SCHEMA_DDL);
    const db = drizzle(client, { schema }) as unknown as AppDatabase;
    app = createApp({
      db,
      jwtSecret: 'test-secret-key-at-least-32-chars-long',
      nodeEnv: 'test',
      enableRateLimit: false,
      creatorVerifier: testVerifier,
      creatorMinViewers: 1,
      creatorSharingEnabled: true,
    });
  });

  afterEach(async () => {
    await client.close();
  });

  it('enforces verified creator ownership, channel-scoped sharing, revocation, and audit logs', async () => {
    const viewerToken = await registerUser(app, 'viewer@example.com', 'Viewer Alice');
    const creatorOneToken = await registerUser(app, 'creator1@example.com', 'Creator One');
    const creatorTwoToken = await registerUser(app, 'creator2@example.com', 'Creator Two');

    // Viewer watches TWO different channels
    const syncRes = await request(app)
      .post('/api/sessions/sync')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        sessions: [
          {
            id: 'sess-ch1',
            videoId: 'vidOne111',
            channelKey: '@CreatorOne',
            title: 'Creator One Video',
            channelName: 'Creator One',
            channelHandle: '@CreatorOne',
            category: 'Engineering',
            contentType: 'video',
            startedAt: '2026-12-20T10:00:00.000Z',
            endedAt: '2026-12-20T10:10:00.000Z',
            activeWatchMs: 600_000,
            mediaProgressMs: 600_000,
            videoDurationSec: 900,
            playbackRateAvg: 1,
            status: 'completed',
            isDemoData: false,
          },
          {
            id: 'sess-ch2',
            videoId: 'vidTwo222',
            channelKey: '@CreatorTwo',
            title: 'Secret Creator Two Video',
            channelName: 'Creator Two',
            channelHandle: '@CreatorTwo',
            category: 'Science',
            contentType: 'video',
            startedAt: '2026-12-20T11:00:00.000Z',
            endedAt: '2026-12-20T11:15:00.000Z',
            activeWatchMs: 900_000,
            mediaProgressMs: 900_000,
            videoDurationSec: 1200,
            playbackRateAvg: 1,
            status: 'completed',
            isDemoData: false,
          },
        ],
      });
    expect(syncRes.status).toBe(200);

    // Unverified user cannot access creator analytics
    const unverifiedRes = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorOneToken}`);
    expect(unverifiedRes.status).toBe(403);

    // Verify Creator One & Creator Two; prevent stealing already-verified channel
    const verify1 = await request(app)
      .post('/api/creator/verify')
      .set('Authorization', `Bearer ${creatorOneToken}`)
      .send({ oauthAccessToken: 'oauth-token-creator-one' });
    expect(verify1.status).toBe(201);

    const stealAttempt = await request(app)
      .post('/api/creator/verify')
      .set('Authorization', `Bearer ${creatorTwoToken}`)
      .send({ oauthAccessToken: 'oauth-token-creator-one' });
    expect(stealAttempt.status).toBe(409);

    const verify2 = await request(app)
      .post('/api/creator/verify')
      .set('Authorization', `Bearer ${creatorTwoToken}`)
      .send({ oauthAccessToken: 'oauth-token-creator-two' });
    expect(verify2.status).toBe(201);

    // Before grant -> below the minimum viewer threshold, so analytics are suppressed
    const beforeGrant = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorOneToken}`);
    expect(beforeGrant.status).toBe(200);
    expect(beforeGrant.body.suppressed).toBe(true);
    expect(beforeGrant.body.threshold).toBe(1);
    expect(beforeGrant.body.contributingViewers).toBe('fewer than 1');
    expect(beforeGrant.body.totalSharedWatchMs).toBeUndefined();
    expect(beforeGrant.body.totalSharedSessions).toBeUndefined();

    // Viewer previews sharing for @CreatorOne
    const previewRes = await request(app)
      .post('/api/sharing/preview')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ channelId: '@CreatorOne', scopeLevel: 'session_summary' });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.preview.sharesOtherChannels).toBe(false);
    expect(previewRes.body.preview.summary.totalWatchMs).toBe(600_000);
    expect(previewRes.body.preview.videos).toHaveLength(1);

    // Viewer grants access ONLY to @CreatorOne
    const grantRes = await request(app)
      .post('/api/sharing/grants')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        channelId: '@CreatorOne',
        channelTitle: 'Creator One',
        scopeLevel: 'session_summary',
      });
    expect(grantRes.status).toBe(201);
    const grantId = grantRes.body.grant.id as string;

    // Creator One sees ONLY Creator One activity
    const creatorOneAnalytics = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorOneToken}`);
    expect(creatorOneAnalytics.status).toBe(200);
    expect(creatorOneAnalytics.body.suppressed).toBe(false);
    expect(creatorOneAnalytics.body.contributingViewers).toBe(1);
    expect(creatorOneAnalytics.body.totalSharedWatchMs).toBe(600_000);
    expect(creatorOneAnalytics.body.topVideos).toHaveLength(1);
    expect(creatorOneAnalytics.body.topVideos[0].title).toBe('Creator One Video');

    // Creator One cannot query Creator Two's channel
    const crossChannelAttempt = await request(app)
      .get('/api/creator/analytics?channelId=@CreatorTwo')
      .set('Authorization', `Bearer ${creatorOneToken}`);
    expect(crossChannelAttempt.status).toBe(403);

    // Creator Two STILL sees no data (and is suppressed below the threshold)
    const creatorTwoAnalytics = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorTwoToken}`);
    expect(creatorTwoAnalytics.status).toBe(200);
    expect(creatorTwoAnalytics.body.suppressed).toBe(true);
    expect(creatorTwoAnalytics.body.threshold).toBe(1);
    expect(creatorTwoAnalytics.body.totalSharedWatchMs).toBeUndefined();
    expect(creatorTwoAnalytics.body.topVideos).toBeUndefined();

    // Another user cannot revoke Viewer Alice's grant
    const badRevoke = await request(app)
      .post(`/api/sharing/grants/${grantId}/revoke`)
      .set('Authorization', `Bearer ${creatorTwoToken}`);
    expect(badRevoke.status).toBe(404);

    // Viewer Alice revokes her grant -> Creator One immediately loses access
    const revokeRes = await request(app)
      .post(`/api/sharing/grants/${grantId}/revoke`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.grant.status).toBe('revoked');

    const afterRevoke = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${creatorOneToken}`);
    expect(afterRevoke.status).toBe(200);
    expect(afterRevoke.body.suppressed).toBe(true);
    expect(afterRevoke.body.threshold).toBe(1);
    expect(afterRevoke.body.contributingViewers).toBe('fewer than 1');
    expect(afterRevoke.body.totalSharedWatchMs).toBeUndefined();

    // Audit log captured granted -> viewed_by_creator -> revoked
    const auditRes = await request(app)
      .get('/api/sharing/audit')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(auditRes.status).toBe(200);
    const actions = (auditRes.body.logs as Array<{ action: string }>).map((l) => l.action);
    expect(actions).toEqual(['revoked', 'viewed_by_creator', 'granted']);
  });
});
