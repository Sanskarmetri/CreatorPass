export interface VerifiedYouTubeChannel {
  channelId: string;
  channelHandle?: string;
  channelTitle: string;
  verificationMethod: 'youtube_oauth';
}

export interface CreatorChannelVerifier {
  verifyWithOAuthToken: (oauthAccessToken: string) => Promise<VerifiedYouTubeChannel | null>;
}

interface YouTubeChannelsApiResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      customUrl?: string;
    };
  }>;
}

/**
 * Official YouTube Data API v3 channel ownership verifier using the creator's
 * `youtube.readonly` OAuth access token (`channels.list?part=id,snippet&mine=true`).
 */
export function createYouTubeOAuthVerifier(fetchFn: typeof fetch = fetch): CreatorChannelVerifier {
  return {
    async verifyWithOAuthToken(oauthAccessToken: string): Promise<VerifiedYouTubeChannel | null> {
      const token = oauthAccessToken.trim();
      if (!token) return null;

      try {
        const res = await fetchFn(
          'https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true',
          {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/json',
            },
          },
        );
        if (!res.ok) return null;

        const data = (await res.json()) as YouTubeChannelsApiResponse;
        const first = data.items?.[0];
        if (!first?.id || !first.snippet?.title) return null;

        const rawCustomUrl = first.snippet.customUrl?.trim();
        const channelHandle = rawCustomUrl
          ? rawCustomUrl.startsWith('@')
            ? rawCustomUrl
            : `@${rawCustomUrl}`
          : undefined;

        return {
          channelId: first.id,
          channelHandle,
          channelTitle: first.snippet.title.trim(),
          verificationMethod: 'youtube_oauth',
        };
      } catch {
        return null;
      }
    },
  };
}
