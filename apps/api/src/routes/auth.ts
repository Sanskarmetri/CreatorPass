import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { signAccessToken } from '../auth/jwt.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import type { AppDatabase } from '../db/bootstrap.js';
import { users, watchSessions } from '../db/schema.js';

const RegisterSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(80),
});

const LoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export function createAuthRouter(
  db: AppDatabase,
  jwtSecret: Uint8Array,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const parsed = RegisterSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid registration input', details: parsed.error.flatten() });
        return;
      }

      const email = parsed.data.email.toLowerCase();
      const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (existing.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }

      const id = randomUUID();
      const passwordHash = await hashPassword(parsed.data.password);

      await db.insert(users).values({
        id,
        email,
        passwordHash,
        displayName: parsed.data.displayName,
      });

      const userDto = { id, email, displayName: parsed.data.displayName };
      const token = await signAccessToken(userDto, jwtSecret);
      res.status(201).json({ token, user: userDto });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = LoginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid email or password format' });
        return;
      }

      const email = parsed.data.email.toLowerCase();
      const rows = await db.select().from(users).where(eq(users.email, email));
      const user = rows[0];

      if (!user || !user.passwordHash) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const ok = await verifyPassword(parsed.data.password, user.passwordHash);
      if (!ok) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const userDto = { id: user.id, email: user.email, displayName: user.displayName };
      const token = await signAccessToken(userDto, jwtSecret);
      res.json({ token, user: userDto });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          displayName: users.displayName,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, userId));

      const user = rows[0];
      if (!user) {
        res.status(404).json({ error: 'Account not found' });
        return;
      }

      const countRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(watchSessions)
        .where(eq(watchSessions.userId, userId));

      res.json({
        user,
        syncedSessionCount: countRows[0]?.count ?? 0,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/account', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      await db.delete(users).where(eq(users.id, userId));
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
