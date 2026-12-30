import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from './schema.js';

export type AppDatabase = PgDatabase<PgQueryResultHKT, typeof schema>;

export const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_devices (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  install_id TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY,
  youtube_channel_id TEXT,
  handle TEXT,
  title TEXT NOT NULL,
  thumbnail_url TEXT,
  metadata_fetched_at TIMESTAMPTZ,
  metadata_expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES channels(id),
  title TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  category_id TEXT,
  metadata_fetched_at TIMESTAMPTZ,
  metadata_expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS watch_sessions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id UUID REFERENCES user_devices(id) ON DELETE SET NULL,
  video_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  title_snapshot TEXT,
  channel_name_snapshot TEXT,
  channel_handle_snapshot TEXT,
  category TEXT NOT NULL DEFAULT 'General',
  content_type TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  active_watch_ms INTEGER NOT NULL,
  media_progress_ms INTEGER NOT NULL,
  video_duration_sec INTEGER NOT NULL,
  playback_rate_avg REAL NOT NULL DEFAULT 1,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watch_sessions_user_started
  ON watch_sessions (user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_watch_sessions_user_channel
  ON watch_sessions (user_id, channel_id, started_at DESC);

ALTER TABLE watch_sessions ALTER COLUMN title_snapshot DROP NOT NULL;
ALTER TABLE watch_sessions ALTER COLUMN channel_name_snapshot DROP NOT NULL;

CREATE TABLE IF NOT EXISTS ai_insights (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  summary_json JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_dismissed BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS creator_profiles (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL UNIQUE,
  channel_handle TEXT,
  channel_title TEXT NOT NULL,
  verification_method TEXT NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  oauth_revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sharing_grants (
  id UUID PRIMARY KEY,
  viewer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL,
  channel_title TEXT NOT NULL,
  status TEXT NOT NULL,
  scope_level TEXT NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sharing_grants_viewer
  ON sharing_grants (viewer_user_id, channel_id, status);

CREATE INDEX IF NOT EXISTS idx_sharing_grants_channel_active
  ON sharing_grants (channel_id, status);

CREATE TABLE IF NOT EXISTS sharing_audit_logs (
  id UUID PRIMARY KEY,
  grant_id UUID REFERENCES sharing_grants(id) ON DELETE SET NULL,
  viewer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL,
  action TEXT NOT NULL,
  metadata_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sharing_audit_viewer
  ON sharing_audit_logs (viewer_user_id, created_at DESC);
`;

export async function ensureDatabaseSchema(pool: pg.Pool): Promise<void> {
  await pool.query(SCHEMA_DDL);
}

export function createPostgresConnection(databaseUrl: string): {
  pool: pg.Pool;
  db: AppDatabase;
} {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });
  return { pool, db };
}
