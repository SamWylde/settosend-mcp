import { createHmac, timingSafeEqual } from 'node:crypto';
import type { WebhookEvent } from './types.js';

/** A webhook whose signing time is further off than this is refused, so that a recorded one cannot be sent again later. */
const TOLERANCE_SECONDS = 300;

export interface ReceivedWebhook {
  /** The webhook's signing secret. It was shown once, when the webhook was made. */
  secret: string | undefined;
  /** The headers of the request: a `Headers` object, or an object with names and values, such as Node's `request.headers`. */
  headers: Headers | Record<string, string | string[] | undefined>;
  /** The body as it arrived. Parsed and written out again it is another text, and the signature no longer fits. */
  body: string | Uint8Array;
}

/** The event, when Set to Send signed exactly this body less than five minutes ago. Otherwise null. */
export function verifyWebhook({ secret, headers, body }: ReceivedWebhook): WebhookEvent | null {
  // With an empty secret anyone could sign.
  if (!secret) throw new TypeError('secret is missing. Pass the signing secret of the webhook.');
  const received: [string, unknown][] = Symbol.iterator in headers ? [...(headers as Headers)] : Object.entries(headers);
  const header = (name: string) => String(received.find(([key]) => key.toLowerCase() === name)?.[1] ?? '');

  const timestamp = header('webhook-timestamp');
  const id = header('webhook-id');
  // Time, id and body are signed as one text, with dots between them. A dot in the id would let the body begin elsewhere.
  if (!/^\d+$/.test(timestamp) || id.includes('.')) return null;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) return null;

  const signed = createHmac('sha256', secret).update(`${timestamp}.${id}.`).update(body).digest('hex');
  const expected = Buffer.from(`v1=${signed}`);
  const given = Buffer.from(header('webhook-signature'));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  return JSON.parse(typeof body === 'string' ? body : new TextDecoder().decode(body)) as WebhookEvent;
}
