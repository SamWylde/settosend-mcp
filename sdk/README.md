# @settosend/sdk

A client for the API of [Set to Send](https://settosend.com). With it, your program can schedule posts to your connected accounts, send their photos and videos, see what became of each post, and check the webhooks that Set to Send sends you.

The API posts to the Bluesky accounts and Pinterest business accounts you have connected. TikTok is not part of the API. The types also name settings of networks that are not open to everyone yet.

The package needs Node 22 or later, has no dependencies and includes its types. Use it on a server only: whoever has your API key can do everything the key is allowed to do.

## Install

```sh
npm install @settosend/sdk
```

In Set to Send, open [Networks, API keys](https://settosend.com/settings/networks#api-keys) and make a key with the permissions your program needs. The [method list](#methods) shows which ones those are. The free plan includes the API.

## Schedule a post

```ts
import { createClient, type Post } from '@settosend/sdk';

const client = createClient({ apiKey: process.env.SETTOSEND_API_KEY });

const post: Post = {
  deliveries: [
    {
      account_key: 'bakery',
      kind: 'text',
      caption: 'Fresh bread from 8 tomorrow.',
      publish_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // in an hour
    },
  ],
};

const { deliveries } = await client.posts.create(post);
```

`account_key` is the short name of a connected account. You find it on the Networks page and with `client.channels.list()`. `publish_at` takes a time with `Z` or an offset, or `'next_slot'` for the next free one of the account's posting times. To post to several accounts at once, add a delivery for each.

A short name can be moved to another account. If somebody approves your posts before your program sends them, also save the account's `id` from `client.channels.list()` and pass it as `expected_channel_id`. When the short name belongs to another account by then, the API refuses the post with the code `invalid`.

For a photo, send the file first:

```ts
import { readFile } from 'node:fs/promises';

const upload = await client.uploads.reserve('image');
await client.uploads.send(upload, await readFile('bread.jpg'));

await client.posts.create({
  deliveries: [
    {
      account_key: 'bakery',
      kind: 'image',
      caption: 'Fresh bread.',
      publish_at: 'next_slot',
      media: [{ ...upload.media, alt: 'A loaf of rye bread on a wooden board' }],
    },
  ],
});
```

To see what became of a post, read its deliveries:

```ts
for (const { id } of deliveries) {
  const { delivery } = await client.deliveries.get(id);
  console.log(delivery.state, delivery.remote_url ?? delivery.last_error);
}
```

A delivery is `queued` until shortly before its time and `live` once it is posted. When it says `needs_attention`, it has stopped, and `last_error` gives the reason. That also happens to a delivery that did not go out within 24 hours of its time, held or not, unless it still waits for an approval in your team. The comment on `state` in the types explains the other states.

When a post is later deleted on its network, its delivery stays `live`. `removed_at` then says when it was deleted or found to be gone, and `remote_url` is `null`.

## Methods

Each method sends one request and gives back the API's answer, with the API's own field names. The [OpenAPI document](https://settosend.com/api/v1/openapi) describes every field, and the [developer pages](https://settosend.com/developers) say what each network takes.

| Method | What it does | Permission |
| --- | --- | --- |
| `channels.list()` | Lists the accounts the key can use, and what each one takes | `posts:read` |
| `channels.boards(id, { include_sections })` | Lists the boards of a Pinterest account | `posts:read` |
| `uploads.reserve(kind)` | Reserves a place for one file: an `image` (JPEG), a `video` (MP4) or a `document` (PDF) | `posts:create` |
| `uploads.send(upload, file)` | Sends the file, a `Uint8Array` or a `Blob` | |
| `posts.validate(post)` | Checks a post without making it | `posts:create` |
| `posts.create(post, { idempotencyKey })` | Makes a post | `posts:create` |
| `deliveries.list({ state, account, tag, from, to, cursor, limit })` | Lists deliveries, the earliest publish time first | `posts:read` |
| `deliveries.get(id)` | Reads one delivery with its files and its history | `posts:read` |
| `deliveries.validateEdit(id, changes)` | Checks an edit without making it | `posts:manage` |
| `deliveries.edit(id, changes, { idempotencyKey })` | Changes a delivery, until Set to Send starts to prepare it up to 30 minutes before its time | `posts:manage` |
| `deliveries.hold(id)` | Keeps a waiting delivery back until you release it | `posts:manage` |
| `deliveries.release(id)` | Releases a held delivery. It goes out at its time, or at once if that passed less than 24 hours ago | `posts:manage` |
| `deliveries.cancel(id)` | Cancels a delivery that was not sent | `posts:manage` |
| `deliveries.retry(id)` | Sends a stopped delivery again, now. Refused unless it is certain that it never posted | `posts:manage` |
| `deliveries.resolve(id, { outcome, url, note })` | Records whether a delivery in doubt was posted. It sends nothing | `posts:manage` |
| `webhooks.list()` | Lists your webhooks | `posts:manage` |
| `webhooks.create({ url, brand_id, after_event_id })` | Adds a webhook and gives you its signing secret | `posts:manage` |
| `webhooks.pause(id)`, `webhooks.resume(id)` | Stops sending to a webhook, and starts again | `posts:manage` |
| `webhooks.remove(id)` | Removes a webhook | `posts:manage` |
| `webhooks.deliveries(id, { cursor })` | Lists what was sent to a webhook, the newest first | `posts:manage` |
| `webhooks.test(id)` | Queues a `webhook.test` event for a webhook that is not paused | `posts:manage` |

On the page where you make a key, `posts:read` is "Read the queue" and `posts:create` is "Create posts". `posts:manage` is "Cancel or hold posts, and say whether one went out", which also covers edits and webhooks.

The API calls a project a `brand`.

`createClient` also takes your own `fetch`, which it then uses for every request, uploads included.

## Errors

A call that was refused, or that got no usable answer, throws a `SetToSendError`:

| Field | What it holds |
| --- | --- |
| `message` | What went wrong, in the API's words when it gave any |
| `status` | The HTTP status, or undefined when no usable answer came |
| `code` | The API's code, when it gave one |
| `errors` | With the code `invalid`: the problems of each delivery |
| `retryAfterSeconds` | How long to wait, when the API said so |
| `idempotencyKey` | The key that `posts.create` or `deliveries.edit` sent |

| Status | Code | What it means |
| --- | --- | --- |
| 400 | `bad_request`, `idempotency_required` | The request, or your idempotency key, is not in the right form |
| 402 | `plan_limit` | The free plan's posts for this month are used up |
| 403 | `forbidden` | The key does not have the permission for this. A key limited to one project also gets it when it adds a webhook for another project, or repeats the exact request (same content and idempotency key) of a post it cannot see |
| 404 | `not_found` | There is nothing with this id, or it belongs to a project the key cannot use |
| 404 | none | The API key is missing, wrong, expired or revoked. The API's answer is empty, so the error's message says it |
| 409 | `wrong_state` | The state of the delivery does not allow this, or the account is switched off |
| 409 | `needs_reconnect` | The account has to be connected again on the Networks page |
| 409 | `idempotency_conflict` | The idempotency key was used for something else, or another request with it is still running. If yours could still be running, wait and repeat the call with the same key |
| 422 | `invalid` | The post has problems, for example an account the key cannot use. They are in `errors` |
| 422 | `invalid_endpoint`, `webhook_limit`, `webhook_test_limit` and others | A webhook call was refused. The API sends only the code |
| 429 | `rate_limited` | Too many requests. See [Limits](#limits) |
| 502 | `upstream_error` | Pinterest did not give its boards |

The package keeps your API key out of its errors, and it writes no logs.

## Repeating a call safely

A call can fail although the post was made: the connection breaks before the answer arrives. If you then send the post again as a new one, it is published twice.

So `posts.create` always sends an `Idempotency-Key`: yours, or a new one. The API makes one post for a key. When the same post comes again with the same key, the API answers with the ids of the first and `replayed: true`. The key that was sent is in `idempotencyKey`, on the result and on the error.

The package itself never repeats a call. This function does, when no usable answer came, when the server failed, when there were too many requests and when the first try may still be running:

```ts
import { setTimeout as wait } from 'node:timers/promises';
import { SetToSendError } from '@settosend/sdk';

async function createOnce(post: Post, idempotencyKey: string) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await client.posts.create(post, { idempotencyKey });
    } catch (error) {
      if (!(error instanceof SetToSendError) || attempt === 5) throw error;
      const { status, code } = error;
      if (status && status < 500 && status !== 429 && code !== 'idempotency_conflict') throw error;
      await wait((error.retryAfterSeconds ?? 2 ** attempt) * 1000);
    }
  }
}

await createOnce(post, 'menu-of-march-1');
```

- Choose the key yourself, as here, if your program could stop between two tries. The id of your own record of the post is a good one. A key has 8 to 200 visible ASCII characters and no spaces.
- Send exactly the same post. Work out `publish_at` once, before the first try. With other content, the API refuses the key with `idempotency_conflict`.
- The API remembers a key until a week after the last delivery of its post was finished.
- `deliveries.edit` works in the same way.
- `hold`, `release`, `cancel`, `retry` and `resolve` take no key. Repeating them never posts twice.
- When `uploads.send` fails, start again with `uploads.reserve`.
- When `webhooks.create` gets no answer, look at `webhooks.list()`. If the webhook was made, remove it and make a new one, because its secret is lost.

## Checking a webhook

You get a signing secret when you add a webhook, with `webhooks.create` or on the [Automation page](https://settosend.com/automation). It is shown only once. Keep it, and check every request with it:

```ts
import { verifyWebhook } from '@settosend/sdk';

export async function POST(request: Request) {
  const event = verifyWebhook({
    secret: process.env.SETTOSEND_WEBHOOK_SECRET,
    headers: request.headers,
    body: await request.text(),
  });
  if (!event) return new Response('Not from Set to Send', { status: 401 });

  if (event.type !== 'webhook.test') console.log(event.data.delivery_id, event.data.state);
  return new Response();
}
```

- `verifyWebhook` gives back the event. It gives back null when the signature is wrong or more than five minutes old.
- Pass the body as it arrived, as text or bytes. Once it was parsed and written out again, the signature no longer fits.
- `headers` can also be an object with names and values, such as `request.headers` in Node's own HTTP server.
- The same event can arrive more than once. Its `id` stays the same, so remember the ones you have handled.
- Answer with a 2xx status when you have stored the event. After any other answer, or none within 8 seconds, it is sent again, up to 8 times in all.
- An event says which delivery changed and what state it is in. It does not hold the caption. Read that with `client.deliveries.get(event.data.delivery_id)`.

## Limits

The service sets these limits, and they can change. The number of requests, posts and webhooks counts for your whole Set to Send account, however many API keys it has.

- 60 posts an hour through the API.
- 120 reads, 60 writes and 30 upload reservations a minute.
- 10 posts in a calendar month (UTC) on the free plan. A post counts once, however many deliveries it has, and `posts.validate` does not count. The [paid plan](https://settosend.com/pricing) has no monthly limit.
- 20 deliveries in a post, and no more than one for each connected account.
- 8 MB for a JPEG, 500 MB for an MP4 and 100 MB for a PDF. A network can take less.
- An upload has to be sent within 30 minutes and used in a post within 24 hours.
- 10 webhooks, and 10 test events an hour for each.

## Support

Write to support@settosend.com.

## Licence

MIT
