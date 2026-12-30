import { createApp } from './app.js';
import {
  resolveCreatorMinViewers,
  resolveCreatorSharingEnabled,
  resolveSnapshotMaxAgeDays,
} from './config.js';
import { createPostgresConnection, ensureDatabaseSchema } from './db/bootstrap.js';

const port = Number(process.env.PORT ?? 4000);
const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://creatorpass:creatorpass_dev_password@127.0.0.1:5432/creatorpass';
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ?? 'http://127.0.0.1:5179,http://localhost:5179'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

async function start() {
  const creatorMinViewers = resolveCreatorMinViewers(undefined, process.env);
  const creatorSharingEnabled = resolveCreatorSharingEnabled(undefined, process.env);
  const snapshotMaxAgeDays = resolveSnapshotMaxAgeDays(undefined, process.env);
  const { pool, db } = createPostgresConnection(databaseUrl);
  await ensureDatabaseSchema(pool);

  const app = createApp({
    db,
    jwtSecret: process.env.JWT_SECRET,
    nodeEnv: process.env.NODE_ENV,
    allowedOrigins,
    creatorMinViewers,
    creatorSharingEnabled,
    snapshotMaxAgeDays,
  });

  app.listen(port, () => {
    console.log(`CreatorPass API listening on http://127.0.0.1:${port}`);
  });
}

void start();
