import { randomUUID } from 'node:crypto';
import { formatVideoTitle } from '@creatorpass/shared';
import { and, desc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDatabase } from '../db/bootstrap.js';
import { sharingAuditLogs, sharingGrants, watchSessions } from '../db/schema.js';
import { CREATOR_SHARING_DISABLED_MESSAGE } from '../sharingPolicy.js';

export const ShareScopeSchema = z.enum(['aggregate_only', 'session_summary']);

const PreviewSchema = z.object({
  channelId: z.string().trim().min(1).max(128),
  scopeLevel: ShareScopeSchema.default('aggregate_only'),
});

const CreateGrantSchema = z.object({
  channelId: z.string().trim().min(1).max(128),
  channelTitle: z.string().trim().min(1).max(160),
  scopeLevel: ShareScopeSchema.default('aggregate_only'),
});

export function createSharingRouter(db: AppDatabase, sharingEnabled: boolean): Router {
  const router = Router();

  router.get('/grants', async (req, res, next) => {
    try {
      const viewerUserId = req.user!.id;
      const grants = await db
        .select()
        .from(sharingGrants)
        .where(eq(sharingGrants.viewerUserId, viewerUserId))
        .orderBy(desc(sharingGrants.grantedAt));

      res.json({ grants });
    } catch (err) {
      next(err);
    }
  });

  router.post('/preview', async (req, res, next) => {
    try {
      const parsed = PreviewSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid preview request' });
        return;
      }

      const viewerUserId = req.user!.id;
      const { channelId, scopeLevel } = parsed.data;

      const rows = await db
        .select()
        .from(watchSessions)
        .where(
          and(
            eq(watchSessions.userId, viewerUserId),
            eq(watchSessions.channelId, channelId),
          ),
        );

      const totalWatchMs = rows.reduce((acc, r) => acc + r.activeWatchMs, 0);
      const uniqueVideoIds = new Set(rows.map((r) => r.videoId));

      const videoBreakdown =
        scopeLevel === 'session_summary'
          ? Array.from(
              rows
                .reduce((map, r) => {
                  const current = map.get(r.videoId) ?? {
                    videoId: r.videoId,
                    title: formatVideoTitle(r.titleSnapshot, r.videoId),
                    watchedMs: 0,
                    sessions: 0,
                  };
                  current.watchedMs += r.activeWatchMs;
                  current.sessions += 1;
                  map.set(r.videoId, current);
                  return map;
                }, new Map<string, { videoId: string; title: string; watchedMs: number; sessions: number }>())
                .values(),
            )
          : undefined;

      res.json({
        preview: {
          channelId,
          scopeLevel,
          sharesViewerEmailOrPassword: false,
          sharesOtherChannels: false,
          summary: {
            totalWatchMs,
            sessionCount: rows.length,
            uniqueVideos: uniqueVideoIds.size,
          },
          videos: videoBreakdown,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/grants', async (req, res, next) => {
    if (!sharingEnabled) {
      res.status(503).json({ error: CREATOR_SHARING_DISABLED_MESSAGE });
      return;
    }
    try {
      const parsed = CreateGrantSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid grant payload', details: parsed.error.flatten() });
        return;
      }

      const viewerUserId = req.user!.id;
      const { channelId, channelTitle, scopeLevel } = parsed.data;
      const now = new Date();

      // Revoke any previous active grant for the same channel before creating the new grant
      await db
        .update(sharingGrants)
        .set({ status: 'revoked', revokedAt: now })
        .where(
          and(
            eq(sharingGrants.viewerUserId, viewerUserId),
            eq(sharingGrants.channelId, channelId),
            eq(sharingGrants.status, 'active'),
          ),
        );

      const grantId = randomUUID();
      await db.insert(sharingGrants).values({
        id: grantId,
        viewerUserId,
        channelId,
        channelTitle,
        status: 'active',
        scopeLevel,
        grantedAt: now,
      });

      await db.insert(sharingAuditLogs).values({
        id: randomUUID(),
        grantId,
        viewerUserId,
        actorUserId: viewerUserId,
        channelId,
        action: 'granted',
        metadataJson: { channelTitle, scopeLevel },
        createdAt: now,
      });

      const [created] = await db
        .select()
        .from(sharingGrants)
        .where(eq(sharingGrants.id, grantId));

      res.status(201).json({ grant: created });
    } catch (err) {
      next(err);
    }
  });

  router.post('/grants/:id/revoke', async (req, res, next) => {
    try {
      const viewerUserId = req.user!.id;
      const grantId = req.params.id;
      const now = new Date();

      const updated = await db
        .update(sharingGrants)
        .set({ status: 'revoked', revokedAt: now })
        .where(
          and(
            eq(sharingGrants.id, grantId),
            eq(sharingGrants.viewerUserId, viewerUserId),
            eq(sharingGrants.status, 'active'),
          ),
        )
        .returning();

      const grant = updated[0];
      if (!grant) {
        res.status(404).json({ error: 'Active sharing grant not found' });
        return;
      }

      await db.insert(sharingAuditLogs).values({
        id: randomUUID(),
        grantId: grant.id,
        viewerUserId,
        actorUserId: viewerUserId,
        channelId: grant.channelId,
        action: 'revoked',
        metadataJson: { channelTitle: grant.channelTitle },
        createdAt: now,
      });

      res.json({ grant });
    } catch (err) {
      next(err);
    }
  });

  router.get('/audit', async (req, res, next) => {
    try {
      const viewerUserId = req.user!.id;
      const logs = await db
        .select()
        .from(sharingAuditLogs)
        .where(eq(sharingAuditLogs.viewerUserId, viewerUserId))
        .orderBy(desc(sharingAuditLogs.createdAt));

      res.json({ logs });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
