import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  googleSub: text('google_sub').unique(),
  displayName: text('display_name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userDevices = pgTable('user_devices', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  installId: text('install_id').notNull().unique(),
  label: text('label').notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
});

export const channels = pgTable('channels', {
  id: text('id').primaryKey(),
  youtubeChannelId: text('youtube_channel_id'),
  handle: text('handle'),
  title: text('title').notNull(),
  thumbnailUrl: text('thumbnail_url'),
  metadataFetchedAt: timestamp('metadata_fetched_at', { withTimezone: true }),
  metadataExpiresAt: timestamp('metadata_expires_at', { withTimezone: true }),
});

export const videos = pgTable('videos', {
  id: text('id').primaryKey(),
  channelId: text('channel_id')
    .notNull()
    .references(() => channels.id),
  title: text('title').notNull(),
  durationSec: integer('duration_sec').notNull(),
  categoryId: text('category_id'),
  metadataFetchedAt: timestamp('metadata_fetched_at', { withTimezone: true }),
  metadataExpiresAt: timestamp('metadata_expires_at', { withTimezone: true }),
});

export const watchSessions = pgTable('watch_sessions', {
  id: text('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  deviceId: uuid('device_id').references(() => userDevices.id, { onDelete: 'set null' }),
  videoId: text('video_id').notNull(),
  channelId: text('channel_id').notNull(),
  titleSnapshot: text('title_snapshot').notNull(),
  channelNameSnapshot: text('channel_name_snapshot').notNull(),
  channelHandleSnapshot: text('channel_handle_snapshot'),
  category: text('category').notNull().default('General'),
  contentType: text('content_type').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
  activeWatchMs: integer('active_watch_ms').notNull(),
  mediaProgressMs: integer('media_progress_ms').notNull(),
  videoDurationSec: integer('video_duration_sec').notNull(),
  playbackRateAvg: real('playback_rate_avg').notNull().default(1),
  status: text('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const aiInsights = pgTable('ai_insights', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  periodType: text('period_type').notNull(),
  periodKey: text('period_key').notNull(),
  summaryJson: jsonb('summary_json').notNull(),
  generatedAt: timestamp('generated_at', { withTimezone: true }).defaultNow().notNull(),
  isDismissed: boolean('is_dismissed').notNull().default(false),
});

export const creatorProfiles = pgTable('creator_profiles', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  channelId: text('channel_id').notNull().unique(),
  channelHandle: text('channel_handle'),
  channelTitle: text('channel_title').notNull(),
  verificationMethod: text('verification_method').notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }).defaultNow().notNull(),
  oauthRevokedAt: timestamp('oauth_revoked_at', { withTimezone: true }),
});

export const sharingGrants = pgTable('sharing_grants', {
  id: uuid('id').primaryKey(),
  viewerUserId: uuid('viewer_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  channelId: text('channel_id').notNull(),
  channelTitle: text('channel_title').notNull(),
  status: text('status').notNull(), // 'active' | 'revoked'
  scopeLevel: text('scope_level').notNull(), // 'aggregate_only' | 'session_summary'
  grantedAt: timestamp('granted_at', { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
});

export const sharingAuditLogs = pgTable('sharing_audit_logs', {
  id: uuid('id').primaryKey(),
  grantId: uuid('grant_id').references(() => sharingGrants.id, { onDelete: 'set null' }),
  viewerUserId: uuid('viewer_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  actorUserId: uuid('actor_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  channelId: text('channel_id').notNull(),
  action: text('action').notNull(), // 'granted' | 'revoked' | 'viewed_by_creator' | 'deleted_by_viewer'
  metadataJson: jsonb('metadata_json').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
