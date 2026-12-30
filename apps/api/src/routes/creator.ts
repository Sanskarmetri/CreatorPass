import { randomUUID } from 'node:crypto';
import { formatVideoTitle } from '@creatorpass/shared';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDatabase } from '../db/bootstrap.js';
import { creatorProfiles, sharingAuditLogs, sharingGrants, watchSessions } from '../db/schema.js';
import type { CreatorChannelVerifier } from '../services/creatorVerifier.js';
import { CREATOR_SHARING_DISABLED_MESSAGE } from '../sharingPolicy.js';

const VerifyCreatorSchema = z.object({
  oauthAccessToken: z.string().trim().min(1).max(4096),
});

export function createCreatorRouter(
  db: AppDatabase,
  verifier: CreatorChannelVerifier,
  minViewers: number,
  sharingEnabled: boolean,
): Router {
  const router = Router();

  router.get('/profile', async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const rows = await db
        .select()
        .from(creatorProfiles)
        .where(and(eq(creatorProfiles.userId, userId), isNull(creatorProfiles.oauthRevokedAt)));

      res.json({ profile: rows[0] ?? null });
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify', async (req, res, next) => {
    if (!sharingEnabled) {
      res.status(503).json({ error: CREATOR_SHARING_DISABLED_MESSAGE });
      return;
    }
    try {
      const parsed = VerifyCreatorSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid YouTube OAuth access token required' });
        return;
      }

      const verified = await verifier.verifyWithOAuthToken(parsed.data.oauthAccessToken);
      if (!verified) {
        res.status(401).json({ error: 'Could not verify YouTube channel ownership' });
        return;
      }

      const userId = req.user!.id;

      // Prevent stealing a channel already verified by a different CreatorPass account
      const existingByChannel = await db
        .select()
        .from(creatorProfiles)
        .where(eq(creatorProfiles.channelId, verified.channelId));

      const claimed = existingByChannel[0];
      if (claimed && claimed.userId !== userId && !claimed.oauthRevokedAt) {
        res.status(409).json({ error: 'Channel is already verified by another account' });
        return;
      }

      const now = new Date();
      if (claimed && claimed.userId === userId) {
        const [updated] = await db
          .update(creatorProfiles)
          .set({
            channelHandle: verified.channelHandle ?? null,
            channelTitle: verified.channelTitle,
            verifiedAt: now,
            oauthRevokedAt: null,
          })
          .where(eq(creatorProfiles.id, claimed.id))
          .returning();
        res.json({ profile: updated });
        return;
      }

      // Remove any previous creator profile owned by this user before storing the verified one
      await db.delete(creatorProfiles).where(eq(creatorProfiles.userId, userId));

      const profileId = randomUUID();
      const [created] = await db
        .insert(creatorProfiles)
        .values({
          id: profileId,
          userId,
          channelId: verified.channelId,
          channelHandle: verified.channelHandle ?? null,
          channelTitle: verified.channelTitle,
          verificationMethod: verified.verificationMethod,
          verifiedAt: now,
        })
        .returning();

      res.status(201).json({ profile: created });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/profile', async (req, res, next) => {
    try {
      const userId = req.user!.id;
      await db.delete(creatorProfiles).where(eq(creatorProfiles.userId, userId));
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  /**
   * Backend-enforced creator analytics endpoint.
   * Strictly verifies:
   * 1. Authenticated user holds an active verified creator profile.
   * 2. If `channelId` query param is supplied, it MUST match their verified channel.
   * 3. Only sessions belonging to viewers with `sharing_grants.status = 'active'` for this channel are included.
   */
  router.get('/analytics', async (req, res, next) => {
    if (!sharingEnabled) {
      res.status(503).json({ error: CREATOR_SHARING_DISABLED_MESSAGE });
      return;
    }
    try {
      const creatorUserId = req.user!.id;
      const profileRows = await db
        .select()
        .from(creatorProfiles)
        .where(
          and(
            eq(creatorProfiles.userId, creatorUserId),
            isNull(creatorProfiles.oauthRevokedAt),
          ),
        );

      const profile = profileRows[0];
      if (!profile) {
        res.status(403).json({ error: 'Verified creator channel ownership is required' });
        return;
      }

      const channelKeys = [profile.channelId];
      if (profile.channelHandle) {
        channelKeys.push(profile.channelHandle);
      }

      const requestedChannelId =
        typeof req.query.channelId === 'string' ? req.query.channelId.trim() : undefined;
      if (requestedChannelId && !channelKeys.includes(requestedChannelId)) {
        res.status(403).json({ error: 'Forbidden: channel does not belong to your verified profile' });
        return;
      }

      const activeGrants = await db
        .select()
        .from(sharingGrants)
        .where(
          and(
            inArray(sharingGrants.channelId, channelKeys),
            eq(sharingGrants.status, 'active'),
          ),
        );

      const distinctGrantViewerIds = new Set(activeGrants.map((g) => g.viewerUserId));
      if (distinctGrantViewerIds.size < minViewers) {
        res.json({
          channel: {
            channelId: profile.channelId,
            channelHandle: profile.channelHandle,
            channelTitle: profile.channelTitle,
          },
          suppressed: true,
          threshold: minViewers,
          contributingViewers: `fewer than ${minViewers}`,
        });
        return;
      }

      const grantByViewer = new Map(activeGrants.map((g) => [g.viewerUserId, g]));
      const viewerIds = Array.from(grantByViewer.keys());

      // Strictly join/scope to BOTH consented viewer IDs AND this verified creator's channel keys
      const sharedSessions = await db
        .select()
        .from(watchSessions)
        .where(
          and(
            inArray(watchSessions.userId, viewerIds),
            inArray(watchSessions.channelId, channelKeys),
          ),
        );

      let totalSharedWatchMs = 0;
      const contributingViewerIds = new Set<string>();
      const videoTotals = new Map<
        string,
        { videoId: string; title: string; totalWatchMs: number; sessionCount: number }
      >();
      const videoViewerIds = new Map<string, Set<string>>();

      for (const s of sharedSessions) {
        const grant = grantByViewer.get(s.userId);
        if (!grant || grant.status !== 'active') continue;

        totalSharedWatchMs += s.activeWatchMs;
        contributingViewerIds.add(s.userId);

        if (grant.scopeLevel === 'session_summary') {
          const current = videoTotals.get(s.videoId) ?? {
            videoId: s.videoId,
            title: formatVideoTitle(s.titleSnapshot, s.videoId),
            totalWatchMs: 0,
            sessionCount: 0,
          };
          current.totalWatchMs += s.activeWatchMs;
          current.sessionCount += 1;
          videoTotals.set(s.videoId, current);

          const viewersForVideo = videoViewerIds.get(s.videoId) ?? new Set<string>();
          viewersForVideo.add(s.userId);
          videoViewerIds.set(s.videoId, viewersForVideo);
        }
      }

      // Record audit log for each active grant whose channel analytics were viewed
      const now = new Date();
      for (const grant of activeGrants) {
        await db.insert(sharingAuditLogs).values({
          id: randomUUID(),
          grantId: grant.id,
          viewerUserId: grant.viewerUserId,
          actorUserId: creatorUserId,
          channelId: grant.channelId,
          action: 'viewed_by_creator',
          metadataJson: { channelTitle: profile.channelTitle, scopeLevel: grant.scopeLevel },
          createdAt: now,
        });
      }

      const topVideos = Array.from(videoTotals.values())
        .filter((video) => (videoViewerIds.get(video.videoId)?.size ?? 0) >= minViewers)
        .sort((a, b) => b.totalWatchMs - a.totalWatchMs);

      res.json({
        channel: {
          channelId: profile.channelId,
          channelHandle: profile.channelHandle,
          channelTitle: profile.channelTitle,
        },
        suppressed: false,
        activeGrantCount: activeGrants.length,
        contributingViewers: contributingViewerIds.size,
        totalSharedWatchMs,
        totalSharedSessions: sharedSessions.length,
        topVideos,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
