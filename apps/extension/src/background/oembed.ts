import type { ResolvedMetadata } from '@ext/lib/messages';
import { getCachedMetadata, putCachedMetadata } from '@ext/storage/db';

interface OEmbedPayload {
  title?: unknown;
  author_name?: unknown;
  author_url?: unknown;
}

/** Extract a stable channelKey and optional @handle from an official YouTube oEmbed author_url. */
export function normalizeChannelFromAuthorUrl(
  authorUrl: string | undefined,
  authorName: string,
): { channelKey: string; channelHandle?: string } {
  if (authorUrl) {
    try {
      const parsed = new URL(authorUrl);
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0]?.startsWith('@')) {
        return { channelKey: parts[0], channelHandle: parts[0] };
      }
      if (parts[0] === 'channel' && parts[1]) {
        return { channelKey: parts[1] };
      }
      if (parts[0]) {
        return { channelKey: parts[0] };
      }
    } catch {
      // Fall back to normalized channel name below
    }
  }

  const slug = authorName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return { channelKey: slug ? `name:${slug}` : 'unknown' };
}

/**
 * Resolve video title and creator via the official public YouTube oEmbed endpoint
 * (no API key required, zero YouTube Data API quota, cached up to 30 days in IndexedDB).
 */
export async function resolveVideoViaOEmbed(
  videoId: string,
  fetchFn: typeof fetch = fetch,
): Promise<ResolvedMetadata | null> {
  const cached = await getCachedMetadata(videoId);
  if (cached) {
    return {
      videoId: cached.videoId,
      title: cached.title,
      channelName: cached.channelName,
      channelKey: cached.channelKey,
      channelHandle: cached.channelHandle,
    };
  }

  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;

  try {
    const res = await fetchFn(endpoint);
    if (!res.ok) return null;

    const json = (await res.json()) as OEmbedPayload;
    const title = typeof json.title === 'string' && json.title.trim() ? json.title.trim() : '';
    const channelName =
      typeof json.author_name === 'string' && json.author_name.trim()
        ? json.author_name.trim()
        : '';

    if (!title || !channelName) return null;

    const authorUrl = typeof json.author_url === 'string' ? json.author_url : undefined;
    const { channelKey, channelHandle } = normalizeChannelFromAuthorUrl(authorUrl, channelName);

    await putCachedMetadata({
      videoId,
      title,
      channelName,
      channelKey,
      channelHandle,
    });

    return {
      videoId,
      title,
      channelName,
      channelKey,
      channelHandle,
    };
  } catch {
    return null;
  }
}
