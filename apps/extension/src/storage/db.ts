import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  cleanYouTubeTitle,
  computeRetentionCutoffIso,
  METADATA_CACHE_TTL_MS,
  type WatchSession,
} from '@creatorpass/shared';

export interface CachedVideoMetadata {
  videoId: string;
  title: string;
  channelName: string;
  channelKey: string;
  channelHandle?: string;
  fetchedAt: number;
  expiresAt: number;
}

interface CreatorPassDB extends DBSchema {
  watch_sessions: {
    key: string;
    value: WatchSession;
    indexes: {
      startedAt: string;
      videoId: string;
      channelKey: string;
      status: string;
    };
  };
  metadata_cache: {
    key: string;
    value: CachedVideoMetadata;
    indexes: {
      expiresAt: number;
    };
  };
}

const DB_NAME = 'creatorpass_local_v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<CreatorPassDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<CreatorPassDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CreatorPassDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('watch_sessions')) {
          const sessions = db.createObjectStore('watch_sessions', { keyPath: 'id' });
          sessions.createIndex('startedAt', 'startedAt');
          sessions.createIndex('videoId', 'videoId');
          sessions.createIndex('channelKey', 'channelKey');
          sessions.createIndex('status', 'status');
        }
        if (!db.objectStoreNames.contains('metadata_cache')) {
          const meta = db.createObjectStore('metadata_cache', { keyPath: 'videoId' });
          meta.createIndex('expiresAt', 'expiresAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function resetDbConnectionForTest(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export async function upsertWatchSession(session: WatchSession): Promise<void> {
  const db = await getDb();
  const cleanedTitle = session.title
    ? cleanYouTubeTitle(session.title) || session.title
    : session.title;
  await db.put('watch_sessions', {
    ...session,
    title: cleanedTitle,
  });
}

export async function listWatchSessions(): Promise<WatchSession[]> {
  const db = await getDb();
  const rows = await db.getAllFromIndex('watch_sessions', 'startedAt');
  return rows
    .map((row) => ({
      ...row,
      title: row.title ? cleanYouTubeTitle(row.title) || row.title : row.title,
    }))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/**
 * Mark any leftover 'active' sessions from a previous browser crash or restart as 'recovered'
 * so they remain safely stored without double-counting.
 */
export async function recoverDanglingSessions(): Promise<number> {
  const db = await getDb();
  const tx = db.transaction('watch_sessions', 'readwrite');
  const index = tx.store.index('status');
  const dangling = await index.getAll('active');

  let recoveredCount = 0;
  for (const session of dangling) {
    await tx.store.put({
      ...session,
      status: 'recovered',
    });
    recoveredCount += 1;
  }

  await tx.done;
  return recoveredCount;
}

export async function getCachedMetadata(
  videoId: string,
  nowMs: number = Date.now(),
): Promise<CachedVideoMetadata | null> {
  const db = await getDb();
  const row = await db.get('metadata_cache', videoId);
  if (!row) return null;

  if (row.expiresAt <= nowMs) {
    await db.delete('metadata_cache', videoId);
    return null;
  }
  return row;
}

export async function putCachedMetadata(
  input: Omit<CachedVideoMetadata, 'fetchedAt' | 'expiresAt'>,
  nowMs: number = Date.now(),
): Promise<CachedVideoMetadata> {
  const record: CachedVideoMetadata = {
    ...input,
    fetchedAt: nowMs,
    expiresAt: nowMs + METADATA_CACHE_TTL_MS,
  };
  const db = await getDb();
  await db.put('metadata_cache', record);
  return record;
}

export async function deleteWatchSession(sessionId: string): Promise<void> {
  const db = await getDb();
  await db.delete('watch_sessions', sessionId);
}

export async function pruneExpiredSessions(
  retentionDays: number,
  nowMs: number = Date.now(),
): Promise<number> {
  const cutoffIso = computeRetentionCutoffIso(retentionDays, nowMs);
  const db = await getDb();
  const tx = db.transaction('watch_sessions', 'readwrite');
  const index = tx.store.index('startedAt');
  const expiredKeys = await index.getAllKeys(IDBKeyRange.upperBound(cutoffIso, true));

  for (const key of expiredKeys) {
    await tx.store.delete(key);
  }
  await tx.done;
  return expiredKeys.length;
}

export async function clearAllLocalData(): Promise<void> {
  const db = await getDb();
  await db.clear('watch_sessions');
  await db.clear('metadata_cache');
}
