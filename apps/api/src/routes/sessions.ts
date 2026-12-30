import { randomUUID } from 'node:crypto';
import {
  filterSessions,
  METADATA_CACHE_TTL_MS,
  WatchSessionSchema,
  type ContentType,
  type SessionStatus,
  type WatchSession,
} from '@creatorpass/shared';
import { and, desc, eq, inArray, isNotNull, lt, or } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDatabase } from '../db/bootstrap.js';
import { channels, sharingAuditLogs, sharingGrants, userDevices, videos, watchSessions } from '../db/schema.js';

const SyncSessionInputSchema = WatchSessionSchema.extend({
  isDemoData: z.literal(false),
  activeWatchMs: z.number().int().nonnegative().max(86_400_000),
}).refine((s) => new Date(s.endedAt).getTime() >= new Date(s.startedAt).getTime(), {
  message: 'endedAt must be greater than or equal to startedAt',
});

const SyncBatchSchema = z.object({
  deviceInstallId: z.string().trim().min(1).max(128).optional(),
  deviceLabel: z.string().trim().min(1).max(80).optional(),
  sessions: z.array(SyncSessionInputSchema).min(1).max(100),
});

const QueryFiltersSchema = z.object({
  query: z.string().max(120).optional(),
  channelKey: z.string().max(128).optional(),
  contentType: z.enum(['all', 'video', 'short']).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export function createSessionsRouter(db: AppDatabase, snapshotMaxAgeDays = 30): Router {
  const router = Router();

  router.post('/sync', async (req, res, next) => {
    try {
      const parsed = SyncBatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid session sync payload', details: parsed.error.flatten() });
        return;
      }

      const userId = req.user!.id;
      const now = new Date();
      const metadataExpiresAt = new Date(now.getTime() + METADATA_CACHE_TTL_MS);

      // Register or update device if provided
      let deviceId: string | null = null;
      if (parsed.data.deviceInstallId) {
        const existingDevices = await db
          .select()
          .from(userDevices)
          .where(eq(userDevices.installId, parsed.data.deviceInstallId));

        const existingDevice = existingDevices[0];
        if (existingDevice && existingDevice.userId !== userId) {
          res.status(403).json({ error: 'Device install ID belongs to another account' });
          return;
        }

        if (existingDevice) {
          deviceId = existingDevice.id;
          await db
            .update(userDevices)
            .set({ lastSeenAt: now })
            .where(and(eq(userDevices.id, existingDevice.id), eq(userDevices.userId, userId)));
        } else {
          deviceId = randomUUID();
          await db.insert(userDevices).values({
            id: deviceId,
            userId,
            installId: parsed.data.deviceInstallId,
            label: parsed.data.deviceLabel ?? 'Chrome Extension',
            lastSeenAt: now,
          });
        }
      }

      // Check for cross-user session ID collision before writing any row
      const incomingIds = parsed.data.sessions.map((s) => s.id);
      const existingSessions = await db
        .select({ id: watchSessions.id, userId: watchSessions.userId })
        .from(watchSessions)
        .where(inArray(watchSessions.id, incomingIds));

      const ownedByCurrentUser = new Set<string>();
      for (const row of existingSessions) {
        if (row.userId !== userId) {
          res.status(403).json({ error: 'Cannot overwrite session owned by another user' });
          return;
        }
        ownedByCurrentUser.add(row.id);
      }

      for (const s of parsed.data.sessions) {
        // Upsert channel & video reference rows (30-day metadata TTL)
        await db
          .insert(channels)
          .values({
            id: s.channelKey,
            handle: s.channelHandle ?? null,
            title: s.channelName,
            metadataFetchedAt: now,
            metadataExpiresAt,
          })
          .onConflictDoUpdate({
            target: channels.id,
            set: {
              title: s.channelName,
              handle: s.channelHandle ?? null,
              metadataFetchedAt: now,
              metadataExpiresAt,
            },
          });

        await db
          .insert(videos)
          .values({
            id: s.videoId,
            channelId: s.channelKey,
            title: s.title,
            durationSec: s.videoDurationSec,
            categoryId: s.category,
            metadataFetchedAt: now,
            metadataExpiresAt,
          })
          .onConflictDoUpdate({
            target: videos.id,
            set: {
              title: s.title,
              durationSec: s.videoDurationSec,
              metadataFetchedAt: now,
              metadataExpiresAt,
            },
          });

        if (ownedByCurrentUser.has(s.id)) {
          await db
            .update(watchSessions)
            .set({
              titleSnapshot: s.title,
              channelNameSnapshot: s.channelName,
              channelHandleSnapshot: s.channelHandle ?? null,
              endedAt: new Date(s.endedAt),
              activeWatchMs: s.activeWatchMs,
              mediaProgressMs: s.mediaProgressMs,
              videoDurationSec: s.videoDurationSec,
              playbackRateAvg: s.playbackRateAvg,
              status: s.status,
            })
            .where(and(eq(watchSessions.id, s.id), eq(watchSessions.userId, userId)));
        } else {
          await db.insert(watchSessions).values({
            id: s.id,
            userId,
            deviceId,
            videoId: s.videoId,
            channelId: s.channelKey,
            titleSnapshot: s.title,
            channelNameSnapshot: s.channelName,
            channelHandleSnapshot: s.channelHandle ?? null,
            category: s.category,
            contentType: s.contentType,
            startedAt: new Date(s.startedAt),
            endedAt: new Date(s.endedAt),
            activeWatchMs: s.activeWatchMs,
            mediaProgressMs: s.mediaProgressMs,
            videoDurationSec: s.videoDurationSec,
            playbackRateAvg: s.playbackRateAvg,
            status: s.status,
          });
        }
      }

      res.json({ syncedCount: parsed.data.sessions.length });
    } catch (err) {
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const parsed = QueryFiltersSchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid query filters' });
        return;
      }

      const userId = req.user!.id;
      const rows = await db
        .select()
        .from(watchSessions)
        .where(eq(watchSessions.userId, userId))
        .orderBy(desc(watchSessions.startedAt));

      const mapped: WatchSession[] = rows.map((r) => ({
        id: r.id,
        videoId: r.videoId,
        channelKey: r.channelId,
        title: r.titleSnapshot,
        channelName: r.channelNameSnapshot,
        channelHandle: r.channelHandleSnapshot ?? undefined,
        category: r.category,
        contentType: r.contentType as ContentType,
        startedAt: r.startedAt.toISOString(),
        endedAt: r.endedAt.toISOString(),
        activeWatchMs: r.activeWatchMs,
        mediaProgressMs: r.mediaProgressMs,
        videoDurationSec: r.videoDurationSec,
        playbackRateAvg: r.playbackRateAvg,
        status: r.status as SessionStatus,
        isDemoData: false,
      }));

      const filtered = filterSessions(mapped, parsed.data);
      res.json({ sessions: filtered });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const sessionId = req.params.id;
      const deleted = await db
        .delete(watchSessions)
        .where(and(eq(watchSessions.id, sessionId), eq(watchSessions.userId, userId)))
        .returning({ id: watchSessions.id });

      if (deleted.length === 0) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      res.json({ deleted: true, id: sessionId });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/', async (req, res, next) => {
    try {
      const userId = req.user!.id;
      await db.delete(watchSessions).where(eq(watchSessions.userId, userId));

      const activeGrants = await db
        .select()
        .from(sharingGrants)
        .where(and(eq(sharingGrants.viewerUserId, userId), eq(sharingGrants.status, 'active')));

      const now = new Date();
      for (const grant of activeGrants) {
        await db.insert(sharingAuditLogs).values({
          id: randomUUID(),
          grantId: grant.id,
          viewerUserId: userId,
          actorUserId: userId,
          channelId: grant.channelId,
          action: 'deleted_by_viewer',
          metadataJson: { channelTitle: grant.channelTitle },
          createdAt: now,
        });
      }

      res.json({ deletedAll: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/maintenance/purge-expired-metadata', async (_req, res, next) => {
    try {
      const now = new Date();
      const expiredVideos = await db
        .update(videos)
        .set({ title: 'Expired Metadata', categoryId: null, metadataFetchedAt: null })
        .where(lt(videos.metadataExpiresAt, now))
        .returning({ id: videos.id });

      const expiredChannels = await db
        .update(channels)
        .set({ title: 'Expired Metadata', thumbnailUrl: null, metadataFetchedAt: null })
        .where(lt(channels.metadataExpiresAt, now))
        .returning({ id: channels.id });

      const snapshotCutoff = new Date(
        now.getTime() - snapshotMaxAgeDays * 24 * 60 * 60 * 1000,
      );
      const scrubbedSessions = await db
        .update(watchSessions)
        .set({ titleSnapshot: null, channelNameSnapshot: null })
        .where(
          and(
            lt(watchSessions.createdAt, snapshotCutoff),
            or(
              isNotNull(watchSessions.titleSnapshot),
              isNotNull(watchSessions.channelNameSnapshot),
            ),
          ),
        )
        .returning({ id: watchSessions.id });

      res.json({
        purgedVideos: expiredVideos.length,
        purgedChannels: expiredChannels.length,
        scrubbedSessionSnapshots: scrubbedSessions.length,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
