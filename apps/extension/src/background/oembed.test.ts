import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeChannelFromAuthorUrl, resolveVideoViaOEmbed } from './oembed.js';
import { clearAllLocalData, resetDbConnectionForTest } from '@ext/storage/db';

afterEach(async () => {
  await clearAllLocalData();
  await resetDbConnectionForTest();
});

describe('oEmbed metadata resolver', () => {
  it('normalizes @handle and /channel/UC... URLs cleanly', () => {
    expect(normalizeChannelFromAuthorUrl('https://www.youtube.com/@ByteCraft', 'ByteCraft')).toEqual({
      channelKey: '@ByteCraft',
      channelHandle: '@ByteCraft',
    });
    expect(
      normalizeChannelFromAuthorUrl('https://www.youtube.com/channel/UC123456', 'Some Channel'),
    ).toEqual({
      channelKey: 'UC123456',
    });
  });

  it('fetches official oEmbed metadata once and serves subsequent lookups from 30-day IndexedDB cache', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        title: 'Clean TypeScript Patterns',
        author_name: 'ByteCraft',
        author_url: 'https://www.youtube.com/@ByteCraft',
      }),
    })) as unknown as typeof fetch;

    const first = await resolveVideoViaOEmbed('abc123456', mockFetch);
    expect(first).toEqual({
      videoId: 'abc123456',
      title: 'Clean TypeScript Patterns',
      channelName: 'ByteCraft',
      channelKey: '@ByteCraft',
      channelHandle: '@ByteCraft',
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const second = await resolveVideoViaOEmbed('abc123456', mockFetch);
    expect(second?.title).toBe('Clean TypeScript Patterns');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
