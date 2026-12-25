import type {
  Channel, ChannelBoards, Created, DeliveryDetail, DeliveryEdit, DeliveryProblem, DeliveryQuery, DeliveryResult, DeliveryState, Edited,
  MediaKind, NewWebhook, Post, Resolution, Upload, WebhookAttempt, WebhookDelivery, WebhookEndpoint,
} from './types.js';

export type * from './types.js';
export { verifyWebhook, type ReceivedWebhook } from './webhooks.js';

const API = 'https://settosend.com/api/v1';

export interface ClientOptions {
  /** An API key from Set to Send: Networks, then API keys. It starts with `ql_`. */
  apiKey: string | undefined;
  /** Used instead of the global `fetch`, for every request. */
  fetch?: typeof fetch;
}

export interface IdempotencyOptions {
  /** 8 to 200 visible ASCII characters. Left out, the call makes a new one. */
  idempotencyKey?: string;
}

/** A request that was refused, or that got no usable answer. */
export class SetToSendError extends Error {
  /** The HTTP status. Undefined when no usable answer came. */
  readonly status?: number;
  /** The API's code, such as `plan_limit`, when it gave one. */
  readonly code?: string;
  /** What is wrong with each delivery, when the API refused a post for its content. */
  readonly errors?: DeliveryProblem[];
  /** How long to wait before the next request, when the API said so. */
  readonly retryAfterSeconds?: number;
  /** The key a create or an edit was sent with. To repeat the call, pass it again. */
  readonly idempotencyKey?: string;

  constructor(message: string, details: Omit<SetToSendError, keyof Error>) {
    super(message);
    this.name = 'SetToSendError';
    Object.assign(this, details);
  }
}

/**
 * A word for what went wrong, such as ECONNRESET or TimeoutError. The failure itself is neither quoted nor attached: a
 * passed-in `fetch` may put the request into it, and with it the API key.
 */
function reason(failure: unknown): string {
  const { cause, code, name } = Object(failure) as { cause?: { code?: unknown }; code?: unknown; name?: unknown };
  return [cause?.code, code, name].find((word) => typeof word === 'string') ?? 'unknown reason';
}

/** What the API says in the body of a refusal. Empty when the body is not the API's. */
function refusalIn(body: string): { code?: string; message?: string; errors?: DeliveryProblem[] } {
  try {
    return JSON.parse(body).error ?? {};
  } catch {
    return {};
  }
}

export type SetToSendClient = ReturnType<typeof createClient>;

/** The API as functions. Each one sends one request, once, and gives back the API's answer. */
export function createClient(options: ClientOptions) {
  const apiKey = options.apiKey?.trim();
  // Checked here because `Headers` would quote a key it cannot take.
  if (!apiKey || !/^[\x21-\x7e]+$/.test(apiKey)) throw new TypeError('apiKey is missing, or it is not an API key of Set to Send.');
  // The API quotes the account_key it was sent, and somebody will send the API key there.
  const hidden = (text: string) => text.replaceAll(apiKey, '[API key]');

  async function request<T>(url: string, init: RequestInit, read: (body: string) => T, idempotencyKey?: string): Promise<T> {
    const { host } = new URL(url);
    const unsure = idempotencyKey === undefined ? ''
      : ` The request may have gone through all the same. Repeat it unchanged, with the idempotency key ${idempotencyKey}.`;
    let response: Response;
    let body: string;
    try {
      // The global fetch is looked up on each request: a test that replaces it later must not reach the real API.
      // Neither the API nor the file host redirects. Following one could take a post or a file somewhere else.
      response = await (options.fetch ?? fetch)(url, { ...init, redirect: 'error' });
      body = await response.text();
      if (response.ok) return read(body);
    } catch (failure) {
      throw new SetToSendError(`No usable answer from ${host} (${hidden(reason(failure))}).${unsure}`, { idempotencyKey });
    }
    const { status } = response;
    const { code, errors, message } = refusalIn(hidden(body));
    const words = message ?? (status === 404 && body === '' && url.startsWith(API)
      ? 'The API key was not accepted: it is missing, wrong, expired or revoked. The API answers that with an empty 404.'
      : `HTTP ${status} from ${host}${code ? `: ${code}` : ''}.`);
    const wait = response.headers.get('retry-after');
    throw new SetToSendError(status >= 500 ? words + unsure : words, {
      status, code, errors, retryAfterSeconds: wait && /^\d+$/.test(wait) ? Number(wait) : undefined, idempotencyKey,
    });
  }

  async function call<T>(
    method: string, path: string[], { query = {}, body, idempotencyKey }: { query?: object; body?: object; idempotencyKey?: string } = {},
  ): Promise<T> {
    // As a part of the address, an empty text and dots would lead to another method's address.
    const wrong = path.find((part) => /^\.{0,2}$/.test(part));
    if (wrong !== undefined) throw new TypeError(`"${wrong}" is not an id.`);
    const url = new URL(`${API}/${path.map(encodeURIComponent).join('/')}`);
    for (const [name, value] of Object.entries(query)) if (value != null) url.searchParams.set(name, String(value));
    const headers = new Headers({ authorization: `Bearer ${apiKey}` });
    if (body) headers.set('content-type', 'application/json');
    if (idempotencyKey !== undefined) headers.set('idempotency-key', idempotencyKey);
    return request<T>(url.href, { method, headers, body: JSON.stringify(body) }, JSON.parse, idempotencyKey);
  }

  return {
    channels: {
      /** The accounts this key can use. */
      list: () => call<{ channels: Channel[] }>('GET', ['channels']),
      /** The boards of a Pinterest account, on request with the sections of the first 25. */
      boards: (channelId: string, { include_sections }: { include_sections?: boolean } = {}) =>
        call<ChannelBoards>('GET', ['channels', channelId, 'boards'], { query: { include_sections: include_sections ? 1 : undefined } }),
    },

    uploads: {
      /** Reserves a place for one file: a JPEG (`image`), an MP4 (`video`) or a PDF (`document`). */
      reserve: (kind: MediaKind) => call<Upload>('POST', ['uploads'], { body: { kind } }),
      /** Sends the file. It goes straight to the file host, with the upload's own headers and never with the API key. */
      send: ({ upload }: Pick<Upload, 'upload'>, file: Blob | Uint8Array) =>
        request<void>(upload.url, { method: upload.method, headers: upload.headers, body: file as RequestInit['body'] }, () => undefined),
    },

    posts: {
      /** Checks a post without making it. */
      validate: (post: Post) => call<Created<null>>('POST', ['posts'], { query: { validate: 1 }, body: post }),
      /**
       * Makes a post. `idempotencyKey` comes back with the answer, and on the error when there is none. When you cannot tell
       * whether the post was made, call again with that key and the same post: with a new key it could be published twice.
       */
      create: async (post: Post, { idempotencyKey = crypto.randomUUID() }: IdempotencyOptions = {}) => {
        const created = await call<Created>('POST', ['posts'], { body: post, idempotencyKey });
        return { ...created, idempotencyKey };
      },
    },

    deliveries: {
      /** Deliveries, the earliest publish time first. `next_cursor` is null on the last page. */
      list: (query?: DeliveryQuery) =>
        call<{ deliveries: DeliveryResult[]; next_cursor: string | null }>('GET', ['deliveries'], { query }),
      /** One delivery with its files and its history. */
      get: (id: string) => call<{ delivery: DeliveryDetail }>('GET', ['deliveries', id]),
      /** Checks an edit without making it. */
      validateEdit: (id: string, changes: DeliveryEdit) =>
        call<Edited>('PATCH', ['deliveries', id], { query: { validate: 1 }, body: changes }),
      /**
       * Changes a delivery, until Set to Send starts to prepare it up to 30 minutes before its time. The idempotency key works as
       * it does for `posts.create`.
       */
      edit: async (id: string, changes: DeliveryEdit, { idempotencyKey = crypto.randomUUID() }: IdempotencyOptions = {}) => {
        const edited = await call<Edited>('PATCH', ['deliveries', id], { body: changes, idempotencyKey });
        return { ...edited, idempotencyKey };
      },
      /** Keeps a waiting delivery back until it is released. */
      hold: (id: string) => call<DeliveryState>('POST', ['deliveries', id, 'hold']),
      /** Releases a held delivery. It goes out at its time, or at once when that passed less than 24 hours ago. */
      release: (id: string) => call<DeliveryState>('POST', ['deliveries', id, 'release']),
      /** Cancels a delivery that was not sent. */
      cancel: (id: string) => call<DeliveryState>('POST', ['deliveries', id, 'cancel']),
      /** Sends a delivery that needs attention again, now. Refused unless it is certain that it never posted. */
      retry: (id: string) => call<DeliveryState>('POST', ['deliveries', id, 'retry']),
      /** Records what you found on the network about a delivery that may have posted. It sends nothing. */
      resolve: (id: string, resolution: Resolution) => call<DeliveryState>('POST', ['deliveries', id, 'resolve'], { body: resolution }),
    },

    webhooks: {
      list: () => call<{ webhooks: WebhookEndpoint[] }>('GET', ['webhooks']),
      /** Adds a webhook. Keep the `secret` for `verifyWebhook`: it is shown only here. */
      create: (webhook: NewWebhook) => call<{ endpoint: WebhookEndpoint; secret: string }>('POST', ['webhooks'], { body: webhook }),
      pause: (id: string) => call<{ ok: boolean }>('PATCH', ['webhooks', id], { body: { paused: true } }),
      resume: (id: string) => call<{ ok: boolean }>('PATCH', ['webhooks', id], { body: { paused: false } }),
      remove: (id: string) => call<{ ok: boolean }>('DELETE', ['webhooks', id]),
      /** What was sent to a webhook lately, newest first, with every attempt. */
      deliveries: (id: string, { cursor }: { cursor?: string | null } = {}) =>
        call<{ deliveries: WebhookDelivery[]; attempts: WebhookAttempt[]; next_cursor: string | null }>(
          'GET', ['webhooks', id, 'deliveries'], { query: { cursor } },
        ),
      /** Queues a `webhook.test` event. A paused webhook gets none and is answered with `not_found`. */
      test: (id: string) => call<{ event_id: string }>('POST', ['webhooks', id, 'test']),
    },
  };
}
