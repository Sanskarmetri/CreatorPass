import type { NextFunction, Request, Response } from 'express';
import { SignJWT, jwtVerify } from 'jose';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function resolveJwtSecret(rawSecret?: string, nodeEnv?: string): Uint8Array {
  const secret = rawSecret?.trim() ?? '';
  if (nodeEnv === 'production' && secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }
  return new TextEncoder().encode(secret || 'dev-only-insecure-secret-do-not-use-prod');
}

export async function signAccessToken(
  user: AuthUser,
  secretKey: Uint8Array,
  expiresIn: string = '7d',
): Promise<string> {
  return new SignJWT({
    email: user.email,
    displayName: user.displayName,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secretKey);
}

export async function verifyAccessToken(
  token: string,
  secretKey: Uint8Array,
): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey);
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.displayName !== 'string'
    ) {
      return null;
    }
    return {
      id: payload.sub,
      email: payload.email,
      displayName: payload.displayName,
    };
  } catch {
    return null;
  }
}

export function createRequireAuth(secretKey: Uint8Array) {
  return async function requireAuth(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const user = await verifyAccessToken(token, secretKey);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    req.user = user;
    next();
  };
}
