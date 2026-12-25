import { inspect } from 'node:util';
import { afterEach, expect, it, vi } from 'vitest';
import { createClient, SetToSendError, verifyWebhook, type Post, type Upload } from '../src/index.js';

const apiKey = 'ql_9fT2-the_secret_key';
const post: Post = { deliveries: [{ account_key: 'bakery', kind: 'text', caption: 'Fresh bread', publish_at: '2027-01-15T07:00:00Z' }] };

const failureOf = (call: Promise<unknown>): Promise<SetToSendError> =>
  call.then(() => expect.unreachable('the call should have failed'), (error) => error);

afterEach(() => vi.useRealTimers());

it.each<[string, () => Promise<Response>]>([
  ['the connection breaks', () => Promise.reject(new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }))],
  ['the server fails', async () => new Response('Internal Server Error', { status: 500 })],
  ['the answer is cut off', async () => new Response('{"post_id":', { status: 201 })],
])('gives back the key with which a repeat cannot make a second post when %s', async (_, lose) => {
  // As the API does it: a new idempotency key makes a post, a known one answers with the post it made.
  const made = new Map<string | null, string>();
  let requests = 0;
  let lost = true;
  const client = createClient({
    apiKey,
    fetch: async (_url, init) => {
      requests += 1;
      const key = new Headers(init?.headers).get('idempotency-key');
      const replayed = made.has(key);
      if (!replayed) made.set(key, `post ${made.size + 1}`);
      return lost ? lose() : Response.json({ post_id: made.get(key), validated_only: false, replayed, deliveries: [] });
    },
  });

  const { idempotencyKey, message } = await failureOf(client.posts.create(post));
  expect(message).toContain(idempotencyKey);
  expect(requests).toBe(1); // it never repeats a write by itself

  lost = false;
  expect(await client.posts.create(post, { idempotencyKey })).toMatchObject({ post_id: 'post 1', replayed: true, idempotencyKey });
  expect(await client.posts.create(post)).toMatchObject({ post_id: 'post 2', replayed: false }); // without the key it is a new post
});

it.each<[string, Response, object]>([
  [
    'the status, code, words and problems',
    Response.json({ error: { code: 'invalid', message: 'Fix the post.', errors: [{ index: 0, account_key: 'bakery', problems: ['Too long.'] }] } }, { status: 422 }),
    { status: 422, code: 'invalid', message: 'Fix the post.', errors: [{ index: 0, account_key: 'bakery', problems: ['Too long.'] }] },
  ],
  [
    'how long to wait',
    Response.json({ error: { code: 'rate_limited', message: 'Too many.' } }, { status: 429, headers: { 'retry-after': '60' } }),
    { status: 429, code: 'rate_limited', retryAfterSeconds: 60 },
  ],
  [
    'the code when the API sends no words, as for webhooks',
    Response.json({ error: { code: 'webhook_limit' } }, { status: 422 }),
    { status: 422, code: 'webhook_limit', message: 'HTTP 422 from settosend.com: webhook_limit.' },
  ],
  [
    'that the key was not accepted, when the API answers an empty 404',
    new Response(null, { status: 404 }),
    { status: 404, code: undefined, message: expect.stringContaining('The API key was not accepted') },
  ],
])('an error tells %s', async (_, answer, expected) => {
  const error = await failureOf(createClient({ apiKey, fetch: async () => answer }).channels.list());
  expect(error).toBeInstanceOf(SetToSendError);
  expect({ ...error, message: error.message }).toMatchObject(expected);
});

it('never shows the API key', async () => {
  // A passed-in fetch whose error holds the whole request, as those of some HTTP libraries do.
  const client = createClient({
    apiKey,
    fetch: async (_url, init) => {
      const request = { ...init, headers: Object.fromEntries(new Headers(init?.headers)) };
      throw Object.assign(new Error(`Failed: ${JSON.stringify(request)}`, { cause: request }), { request });
    },
  });
  const error = await failureOf(client.posts.create(post));
  // The API quotes the account key it was sent.
  const quoted = await failureOf(createClient({
    apiKey,
    fetch: async () => Response.json({ error: { code: 'invalid', message: `There is no account ${apiKey}.`, errors: [{ index: 0, account_key: apiKey, problems: [apiKey] }] } }, { status: 422 }),
  }).posts.create(post));
  expect(quoted.errors?.[0].account_key).toBe('[API key]');
  // Headers would quote a key it cannot carry.
  const refused = await failureOf((async () => createClient({ apiKey: `${apiKey}\n${apiKey}` }))());
  expect(inspect({ client, error, quoted, refused }, { depth: Infinity, showHidden: true })).not.toContain(apiKey);
});

it('sends a file with the headers of its upload, and without the API key', async () => {
  const requests: [string, RequestInit | undefined][] = [];
  const client = createClient({ apiKey, fetch: async (url, init) => { requests.push([String(url), init]); return new Response(); } });
  const upload: Upload['upload'] = {
    method: 'PUT', url: 'https://files.example/?pathname=a.jpg', headers: { authorization: 'Bearer for-this-file', 'x-content-type': 'image/jpeg' },
  };
  const file = new Uint8Array([0xff, 0xd8, 0xff]);

  await client.uploads.send({ upload }, file);
  expect(requests).toEqual([[upload.url, { method: 'PUT', headers: upload.headers, body: file, redirect: 'error' }]]);

  const refusing = createClient({ apiKey, fetch: async () => new Response(null, { status: 404 }) });
  expect((await failureOf(refusing.uploads.send({ upload }, file))).message).toBe('HTTP 404 from files.example.');
});

it('refuses an id that would lead to the address of another method', async () => {
  const fetch = vi.fn();
  const client = createClient({ apiKey, fetch });
  for (const id of ['', '.', '..']) await expect(client.webhooks.deliveries(id)).rejects.toThrow('is not an id');
  expect(fetch).not.toHaveBeenCalled();
});

it('accepts a webhook as the server signs it, for five minutes, and no other', () => {
  const secret = 'the signing secret';
  const event = { id: 'c7b8f92e-3a41-4e7b-9d1a-123456789abc', type: 'webhook.test', created_at: '2027-01-15T07:00:00.000Z', data: { test: true, name: 'Bäckerei' } };
  // Recorded from the server's own sender, five seconds after the event.
  const body = JSON.stringify(event);
  const headers = {
    'webhook-id': event.id,
    'webhook-timestamp': '1799996405',
    'webhook-signature': 'v1=b4647f2d733fab3a2d33a1785d7ba5b0907b49a71eaaa0725e3a7f15c479fc79',
  };
  const sentAt = Date.parse('2027-01-15T07:00:05.000Z');
  vi.useFakeTimers({ toFake: ['Date'], now: sentAt });

  expect(verifyWebhook({ secret, headers, body })).toEqual(event);
  expect(verifyWebhook({ secret, headers: new Headers(headers), body: new TextEncoder().encode(body) })).toEqual(event);

  const capitals = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.replace('webhook', 'Webhook'), value]));
  expect(verifyWebhook({ secret, headers: capitals, body })).toEqual(event);

  expect(verifyWebhook({ secret, headers, body: body.replace('true', 'false') })).toBeNull();
  // The same signed text, cut at the dot of `webhook.test`.
  const cut = body.indexOf('.test');
  expect(verifyWebhook({ secret, headers: { ...headers, 'webhook-id': `${event.id}.${body.slice(0, cut)}` }, body: body.slice(cut + 1) })).toBeNull();
  expect(verifyWebhook({ secret, headers: { ...headers, 'webhook-id': 'another' }, body })).toBeNull();
  expect(verifyWebhook({ secret: 'another secret', headers, body })).toBeNull();
  expect(verifyWebhook({ secret, headers: {}, body })).toBeNull();
  expect(() => verifyWebhook({ secret: '', headers, body })).toThrow('secret is missing');

  vi.setSystemTime(sentAt + 302_000);
  expect(verifyWebhook({ secret, headers, body })).toBeNull();
});
