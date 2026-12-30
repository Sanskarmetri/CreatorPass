import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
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
    return null;
  },
};

async function makeApp(creatorSharingEnabled?: boolean) {
  const client = new PGlite();
  await client.exec(SCHEMA_DDL);
  const db = drizzle(client, { schema }) as unknown as AppDatabase;
  const app = createApp({
    db,
    jwtSecret: 'test-secret-key-at-least-32-chars-long',
    nodeEnv: 'test',
    enableRateLimit: false,
    creatorVerifier: testVerifier,
    creatorMinViewers: 1,
    ...(creatorSharingEnabled === undefined ? {} : { creatorSharingEnabled }),
  });
  return { app, client };
}

async function registerUser(app: ReturnType<typeof createApp>): Promise<string> {
  const res = await request(app).post('/api/auth/register').send({
    email: 'policy@example.com',
    password: 'StrongPassword123!',
    displayName: 'Policy User',
  });
  expect(res.status).toBe(201);
  return res.body.token as string;
}

describe('CREATOR_SHARING_ENABLED policy gate', () => {
  let client: PGlite | null = null;
  let app: ReturnType<typeof createApp>;

  afterEach(async () => {
    await client?.close();
    client = null;
  });

  it('defaults to disabled and returns 503 with a clear message from gated routes', async () => {
    const setup = await makeApp();
    app = setup.app;
    client = setup.client;

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.creatorSharingEnabled).toBe(false);

    const token = await registerUser(app);

    const verify = await request(app)
      .post('/api/creator/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ oauthAccessToken: 'oauth-token-creator-one' });
    expect(verify.status).toBe(503);
    expect(verify.body.error).toMatch(/preview-only and not enabled/i);

    const analytics = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${token}`);
    expect(analytics.status).toBe(503);
    expect(analytics.body.error).toMatch(/preview-only and not enabled/i);

    const grant = await request(app)
      .post('/api/sharing/grants')
      .set('Authorization', `Bearer ${token}`)
      .send({
        channelId: '@CreatorOne',
        channelTitle: 'Creator One',
        scopeLevel: 'aggregate_only',
      });
    expect(grant.status).toBe(503);
    expect(grant.body.error).toMatch(/preview-only and not enabled/i);
  });

  it('allows verify, grant creation, and analytics when explicitly enabled', async () => {
    const setup = await makeApp(true);
    app = setup.app;
    client = setup.client;

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.creatorSharingEnabled).toBe(true);

    const token = await registerUser(app);

    const verify = await request(app)
      .post('/api/creator/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ oauthAccessToken: 'oauth-token-creator-one' });
    expect(verify.status).toBe(201);

    const grant = await request(app)
      .post('/api/sharing/grants')
      .set('Authorization', `Bearer ${token}`)
      .send({
        channelId: '@CreatorOne',
        channelTitle: 'Creator One',
        scopeLevel: 'aggregate_only',
      });
    expect(grant.status).toBe(201);

    const analytics = await request(app)
      .get('/api/creator/analytics')
      .set('Authorization', `Bearer ${token}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.suppressed).toBe(false);
  });
});
