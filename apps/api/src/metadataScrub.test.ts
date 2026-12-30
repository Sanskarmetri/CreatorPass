import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SCHEMA_DDL, type AppDatabase } from './db/bootstrap.js';
import * as schema from './db/schema.js';

function makeSession(id: string, videoId: string, title: string, watchMs: number) {
  return {
    id,
    videoId,
    channelKey: '@CreatorOne',
    title,
    channelName: 'Creator One',
    channelHandle: '@CreatorOne',
    category: 'Engineering',
    contentType: 'video' as const,
    startedAt: '2026-12-01T10:00:00.000Z',
    endedAt: '2026-12-01T10:10:00.000Z',
    activeWatchMs: watchMs,
    mediaProgressMs: watchMs,
    videoDurationSec: 900,
    playbackRateAvg: 1,
    status: 'completed' as const,
    isDemoData: false as const,
  };
}

describe('Server-side watch_session snapshot scrubbing', () => {
  let client: PGlite;
  let app: ReturnType<typeof createApp>;
  let db: AppDatabase;

  afterEach(async () => {
    await client.close();
  });

  it('nulls snapshots older than SNAPSHOT_MAX_AGE_DAYS, keeps newer snapshots, and preserves watch time and IDs', async () => {
    client = new PGlite();
    await client.exec(SCHEMA_DDL);
    db = drizzle(client, { schema }) as unknown as AppDatabase;
    app = createApp({
      db,
      jwtSecret: 'test-secret-key-at-least-32-chars-long',
      nodeEnv: 'test',
      enableRateLimit: false,
      snapshotMaxAgeDays: 30,
    });

    const reg = await request(app).post('/api/auth/register').send({
      email: 'scrub@example.com',
      password: 'StrongPassword123!',
      displayName: 'Scrub User',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.token as string;

    const sync = await request(app)
      .post('/api/sessions/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({
        sessions: [
          makeSession('sess-old', 'vidOld0001', 'Old Title Snapshot', 600_000),
          makeSession('sess-new', 'vidNew0001', 'New Title Snapshot', 300_000),
        ],
      });
    expect(sync.status).toBe(200);

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    await db
      .update(schema.watchSessions)
      .set({ createdAt: new Date(now - 31 * dayMs) })
      .where(eq(schema.watchSessions.id, 'sess-old'));
    await db
      .update(schema.watchSessions)
      .set({ createdAt: new Date(now - 29 * dayMs) })
      .where(eq(schema.watchSessions.id, 'sess-new'));

    const purge = await request(app)
      .post('/api/sessions/maintenance/purge-expired-metadata')
      .set('Authorization', `Bearer ${token}`);
    expect(purge.status).toBe(200);
    expect(purge.body.scrubbedSessionSnapshots).toBe(1);

    const rows = await db.select().from(schema.watchSessions);
    const oldRow = rows.find((r) => r.id === 'sess-old');
    const newRow = rows.find((r) => r.id === 'sess-new');
    expect(oldRow).toBeDefined();
    expect(newRow).toBeDefined();

    expect(oldRow?.titleSnapshot).toBeNull();
    expect(oldRow?.channelNameSnapshot).toBeNull();
    expect(oldRow?.videoId).toBe('vidOld0001');
    expect(oldRow?.channelId).toBe('@CreatorOne');
    expect(oldRow?.activeWatchMs).toBe(600_000);

    expect(newRow?.titleSnapshot).toBe('New Title Snapshot');
    expect(newRow?.channelNameSnapshot).toBe('Creator One');
    expect(newRow?.videoId).toBe('vidNew0001');
    expect(newRow?.channelId).toBe('@CreatorOne');
    expect(newRow?.activeWatchMs).toBe(300_000);

    const list = await request(app)
      .get('/api/sessions')
      .set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    const listedOld = (list.body.sessions as Array<Record<string, unknown>>).find(
      (s) => s.id === 'sess-old',
    );
    expect(listedOld?.title).toBeNull();
    expect(listedOld?.channelName).toBeNull();
    expect(listedOld?.videoId).toBe('vidOld0001');
    expect(listedOld?.activeWatchMs).toBe(600_000);

    const secondPurge = await request(app)
      .post('/api/sessions/maintenance/purge-expired-metadata')
      .set('Authorization', `Bearer ${token}`);
    expect(secondPurge.status).toBe(200);
    expect(secondPurge.body.scrubbedSessionSnapshots).toBe(0);
  });
});
