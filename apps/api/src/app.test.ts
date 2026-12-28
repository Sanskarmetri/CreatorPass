import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SCHEMA_DDL, type AppDatabase } from './db/bootstrap.js';
import * as schema from './db/schema.js';

async function createTestApp() {
  const client = new PGlite();
  await client.exec(SCHEMA_DDL);
  const db = drizzle(client, { schema }) as unknown as AppDatabase;
  const app = createApp({
    db,
    jwtSecret: 'test-secret-key-at-least-32-chars-long',
    nodeEnv: 'test',
    enableRateLimit: false,
  });
  return { app, client };
}

const VALID_SESSION = {
  id: 'sess-user-a-1',
  videoId: 'vidMock0001',
  channelKey: '@CreatorOne',
  title: 'Private Architecture Lesson',
  channelName: 'Creator One',
  channelHandle: '@CreatorOne',
  category: 'Engineering',
  contentType: 'video' as const,
  startedAt: '2026-12-18T04:00:00.000Z',
  endedAt: '2026-12-18T04:10:00.000Z',
  activeWatchMs: 600_000,
  mediaProgressMs: 600_000,
  videoDurationSec: 900,
  playbackRateAvg: 1,
  status: 'completed' as const,
  isDemoData: false as const,
};

describe('CreatorPass Phase 4 API & Security Isolation', () => {
  let app: ReturnType<typeof createApp>;
  let client: PGlite;

  beforeEach(async () => {
    const setup = await createTestApp();
    app = setup.app;
    client = setup.client;
  });

  afterEach(async () => {
    await client.close();
  });

  it('registers, logs in, rejects invalid credentials, and blocks unauthenticated session access', async () => {
    const unauth = await request(app).get('/api/sessions');
    expect(unauth.status).toBe(401);

    const reg = await request(app).post('/api/auth/register').send({
      email: 'alice@example.com',
      password: 'StrongPassword123!',
      displayName: 'Alice',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();
    expect(reg.body.user.passwordHash).toBeUndefined();

    const dup = await request(app).post('/api/auth/register').send({
      email: 'alice@example.com',
      password: 'StrongPassword123!',
      displayName: 'Alice',
    });
    expect(dup.status).toBe(409);

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword',
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'StrongPassword123!',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toBeTruthy();
  });

  it('rejects demo data payloads and enforces strict cross-user isolation (IDOR prevention)', async () => {
    const aliceReg = await request(app).post('/api/auth/register').send({
      email: 'alice@example.com',
      password: 'StrongPassword123!',
      displayName: 'Alice',
    });
    const bobReg = await request(app).post('/api/auth/register').send({
      email: 'bob@example.com',
      password: 'StrongPassword456!',
      displayName: 'Bob',
    });

    const aliceToken = aliceReg.body.token as string;
    const bobToken = bobReg.body.token as string;

    // Demo data must be rejected by sync endpoint
    const demoSync = await request(app)
      .post('/api/sessions/sync')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        sessions: [{ ...VALID_SESSION, isDemoData: true }],
      });
    expect(demoSync.status).toBe(400);

    // Alice syncs a real session
    const syncOk = await request(app)
      .post('/api/sessions/sync')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        deviceInstallId: 'ext-alice-mac',
        sessions: [VALID_SESSION],
      });
    expect(syncOk.status).toBe(200);
    expect(syncOk.body.syncedCount).toBe(1);

    // Bob cannot see Alice's sessions
    const bobList = await request(app)
      .get('/api/sessions')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobList.status).toBe(200);
    expect(bobList.body.sessions).toHaveLength(0);

    // Bob cannot delete Alice's session
    const bobDelete = await request(app)
      .delete(`/api/sessions/${VALID_SESSION.id}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobDelete.status).toBe(404);

    // Bob cannot overwrite Alice's session via sync
    const bobOverwrite = await request(app)
      .post('/api/sessions/sync')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        sessions: [{ ...VALID_SESSION, title: 'Hijacked Title' }],
      });
    expect(bobOverwrite.status).toBe(403);

    // Alice still owns her original session untouched
    const aliceList = await request(app)
      .get('/api/sessions')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(aliceList.body.sessions).toHaveLength(1);
    expect(aliceList.body.sessions[0].title).toBe('Private Architecture Lesson');

    // Account deletion cascades sessions
    const delAccount = await request(app)
      .delete('/api/auth/account')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(delAccount.status).toBe(200);

    const meAfter = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(meAfter.status).toBe(404);
  });
});
