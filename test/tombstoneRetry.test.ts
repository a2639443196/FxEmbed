import { afterEach, expect, test, vi } from 'vitest';
import { twitterFetch } from '../packages/atmosphere/src/providers/twitter/fetch.js';
import * as twitterRuntime from '../packages/atmosphere/src/providers/twitter-runtime.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('retries with account proxy when guest response is a TweetTombstone (BlurredMediaTombstone)', async () => {
  let listed = 0;
  vi.spyOn(twitterRuntime, 'getTwitterProxyRuntime').mockReturnValue({
    initCredentials: async () => {},
    hasBundledEncryptedCredentials: () => true,
    hasDecryptedCredentials: () => true,
    getRandomTwitterAccount: () => ({ username: 'a', authToken: 't', csrfToken: 'c' })
  });
  vi.stubGlobal('caches', undefined);
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    if (req.url.endsWith('/guest/activate.json')) return Response.json({ guest_token: 'g' });
    // first attempt (guest): tombstone; second (account proxy): success
    listed++;
    if (listed === 1) {
      return Response.json({
        data: { tweetResult: { result: { __typename: 'TweetTombstone', tombstone: { __typename: 'BlurredMediaTombstone' } } } }
      });
    }
    return Response.json({ data: { tweetResult: { result: { __typename: 'Tweet', rest_id: '1' } } } });
  });

  const out = (await twitterFetch(
    { credentialKey: 'k', t: (k: string) => k },
    { url: 'https://api.x.com/graphql/x/TweetResultByRestId', useElongator: false }
  )) as any;
  expect(listed).toBeGreaterThanOrEqual(2);
  expect((out as any).data.tweetResult.result.__typename).toBe('Tweet');
});
