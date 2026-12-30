import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CREATOR_MIN_VIEWERS,
  DEFAULT_CREATOR_SHARING_ENABLED,
  DEFAULT_SNAPSHOT_MAX_AGE_DAYS,
  parseBooleanEnv,
  parsePositiveIntegerEnv,
  resolveCreatorMinViewers,
  resolveCreatorSharingEnabled,
  resolveSnapshotMaxAgeDays,
  validateBoolean,
  validatePositiveInteger,
} from './config.js';

describe('API configuration parsing', () => {
  it('defaults CREATOR_MIN_VIEWERS to 5 and accepts positive integers', () => {
    expect(DEFAULT_CREATOR_MIN_VIEWERS).toBe(5);
    expect(parsePositiveIntegerEnv('CREATOR_MIN_VIEWERS', undefined, 5)).toBe(5);
    expect(parsePositiveIntegerEnv('CREATOR_MIN_VIEWERS', '', 5)).toBe(5);
    expect(parsePositiveIntegerEnv('CREATOR_MIN_VIEWERS', ' 12 ', 5)).toBe(12);
    expect(resolveCreatorMinViewers(undefined, {})).toBe(5);
    expect(resolveCreatorMinViewers(undefined, { CREATOR_MIN_VIEWERS: '3' })).toBe(3);
    expect(resolveCreatorMinViewers(2)).toBe(2);
  });

  it('rejects invalid CREATOR_MIN_VIEWERS values at startup', () => {
    expect(() => parsePositiveIntegerEnv('CREATOR_MIN_VIEWERS', '0', 5)).toThrow(
      /CREATOR_MIN_VIEWERS must be a positive integer/,
    );
    expect(() => parsePositiveIntegerEnv('CREATOR_MIN_VIEWERS', '-2', 5)).toThrow(
      /CREATOR_MIN_VIEWERS must be a positive integer/,
    );
    expect(() => parsePositiveIntegerEnv('CREATOR_MIN_VIEWERS', '2.5', 5)).toThrow(
      /CREATOR_MIN_VIEWERS must be a positive integer/,
    );
    expect(() => parsePositiveIntegerEnv('CREATOR_MIN_VIEWERS', 'abc', 5)).toThrow(
      /CREATOR_MIN_VIEWERS must be a positive integer/,
    );
    expect(() => validatePositiveInteger('creatorMinViewers', 0)).toThrow(
      /creatorMinViewers must be a positive integer/,
    );
  });

  it('defaults CREATOR_SHARING_ENABLED to false and parses explicit boolean values', () => {
    expect(DEFAULT_CREATOR_SHARING_ENABLED).toBe(false);
    expect(parseBooleanEnv('CREATOR_SHARING_ENABLED', undefined, false)).toBe(false);
    expect(parseBooleanEnv('CREATOR_SHARING_ENABLED', '', false)).toBe(false);
    expect(parseBooleanEnv('CREATOR_SHARING_ENABLED', 'false', false)).toBe(false);
    expect(parseBooleanEnv('CREATOR_SHARING_ENABLED', 'TRUE', false)).toBe(true);
    expect(parseBooleanEnv('CREATOR_SHARING_ENABLED', '1', false)).toBe(true);
    expect(parseBooleanEnv('CREATOR_SHARING_ENABLED', '0', true)).toBe(false);
    expect(resolveCreatorSharingEnabled(undefined, {})).toBe(false);
    expect(resolveCreatorSharingEnabled(undefined, { CREATOR_SHARING_ENABLED: 'true' })).toBe(true);
    expect(resolveCreatorSharingEnabled(true)).toBe(true);
    expect(resolveCreatorSharingEnabled(false)).toBe(false);
  });

  it('rejects invalid CREATOR_SHARING_ENABLED values at startup', () => {
    expect(() => parseBooleanEnv('CREATOR_SHARING_ENABLED', 'yes', false)).toThrow(
      /CREATOR_SHARING_ENABLED must be "true" or "false"/,
    );
    expect(() => parseBooleanEnv('CREATOR_SHARING_ENABLED', 'enabled', false)).toThrow(
      /CREATOR_SHARING_ENABLED must be "true" or "false"/,
    );
    expect(() => validateBoolean('creatorSharingEnabled', 'true' as unknown as boolean)).toThrow(
      /creatorSharingEnabled must be a boolean/,
    );
  });

  it('defaults SNAPSHOT_MAX_AGE_DAYS to 30 and validates it as a positive integer', () => {
    expect(DEFAULT_SNAPSHOT_MAX_AGE_DAYS).toBe(30);
    expect(resolveSnapshotMaxAgeDays(undefined, {})).toBe(30);
    expect(resolveSnapshotMaxAgeDays(undefined, { SNAPSHOT_MAX_AGE_DAYS: '7' })).toBe(7);
    expect(resolveSnapshotMaxAgeDays(14)).toBe(14);
    expect(() => resolveSnapshotMaxAgeDays(undefined, { SNAPSHOT_MAX_AGE_DAYS: '0' })).toThrow(
      /SNAPSHOT_MAX_AGE_DAYS must be a positive integer/,
    );
  });
});
