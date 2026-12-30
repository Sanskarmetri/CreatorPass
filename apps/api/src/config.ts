export const DEFAULT_CREATOR_MIN_VIEWERS = 5;
export const DEFAULT_CREATOR_SHARING_ENABLED = false;
export const DEFAULT_SNAPSHOT_MAX_AGE_DAYS = 30;

export function parsePositiveIntegerEnv(
  name: string,
  raw: string | undefined,
  defaultValue: number,
): number {
  if (raw === undefined || raw.trim() === '') {
    return defaultValue;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${name} must be a positive integer`);
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

export function validatePositiveInteger(name: string, value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export function parseBooleanEnv(
  name: string,
  raw: string | undefined,
  defaultValue: boolean,
): boolean {
  if (raw === undefined || raw.trim() === '') {
    return defaultValue;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  throw new Error(`${name} must be "true" or "false"`);
}

export function validateBoolean(name: string, value: boolean): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${name} must be a boolean`);
  }
  return value;
}

export function resolveCreatorMinViewers(
  configValue: number | undefined,
  env: Record<string, string | undefined> = process.env,
): number {
  if (configValue !== undefined) {
    return validatePositiveInteger('creatorMinViewers', configValue);
  }
  return parsePositiveIntegerEnv(
    'CREATOR_MIN_VIEWERS',
    env.CREATOR_MIN_VIEWERS,
    DEFAULT_CREATOR_MIN_VIEWERS,
  );
}

export function resolveCreatorSharingEnabled(
  configValue: boolean | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (configValue !== undefined) {
    return validateBoolean('creatorSharingEnabled', configValue);
  }
  return parseBooleanEnv(
    'CREATOR_SHARING_ENABLED',
    env.CREATOR_SHARING_ENABLED,
    DEFAULT_CREATOR_SHARING_ENABLED,
  );
}

export function resolveSnapshotMaxAgeDays(
  configValue: number | undefined,
  env: Record<string, string | undefined> = process.env,
): number {
  if (configValue !== undefined) {
    return validatePositiveInteger('snapshotMaxAgeDays', configValue);
  }
  return parsePositiveIntegerEnv(
    'SNAPSHOT_MAX_AGE_DAYS',
    env.SNAPSHOT_MAX_AGE_DAYS,
    DEFAULT_SNAPSHOT_MAX_AGE_DAYS,
  );
}
