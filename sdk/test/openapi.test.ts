import { expect, expectTypeOf, it } from 'vitest';
import document from './openapi.json' with { type: 'json' };
import {
  createClient, type Channel, type Created, type Delivery, type DeliveryDetail, type DeliveryEdit, type DeliveryQuery, type DeliveryResult,
  type Media, type NewWebhook, type PinterestBoard, type PinterestSection, type Post, type Resolution, type SetToSendError,
  type ThreadPart, type Upload, type WebhookAttempt, type WebhookDelivery, type WebhookEndpoint,
} from '../src/index.js';

// The package sends what the API's document describes. openapi.json is a saved copy of https://settosend.com/api/v1/openapi. A
// failure after saving it again means that the two have drifted apart: change src, README.md and this file to fit the
// document, and raise the package's version.

type Schemas = typeof document.components.schemas;

type Operation = {
  parameters?: { name: string; in: string }[];
  requestBody?: { content: { 'application/json': { schema: { $ref?: string; properties?: object } } } };
};

/** Every operation of the document with the names it takes: in the query, in a header of its own, or first in the body. */
function documentedOperations() {
  const operations: Record<string, Set<string>> = {};
  for (const [path, methods] of Object.entries(document.paths)) {
    for (const [method, { parameters = [], requestBody }] of Object.entries(methods as Record<string, Operation>)) {
      const schema = requestBody?.content['application/json'].schema;
      const named = schema?.$ref && document.components.schemas[schema.$ref.split('/').at(-1) as 'Post' | 'DeliveryEdit'];
      operations[`${method.toUpperCase()} ${path}`] = new Set([
        ...parameters.filter((p) => p.in !== 'path').map((p) => `${p.in} ${p.name.toLowerCase()}`),
        ...Object.keys((named || schema)?.properties ?? {}).map((name) => `body ${name}`),
      ]);
    }
  }
  // A public download of a workflow for n8n, not a call an account makes.
  delete operations['GET /api/v1/examples/n8n'];
  return operations;
}

// Required<>: a field that is added to a type of the package has to be sent here too.
const edit: Required<DeliveryEdit> = {
  caption: 'Fresh bread', title: null, link_url: null, first_comment: 'From 8', follow_up_comments: ['Until 6'], options: { langs: ['en'] },
  publish_at: '2027-01-15T07:00:00Z', like: true, media: [],
};
const post: Required<Post> = { brand: 'bakery', label: 'Bread', tags: ['bread'], deliveries: [{ ...edit, account_key: 'bakery', kind: 'text' }] };
const query: Required<DeliveryQuery> = {
  state: 'queued,live', account: 'bakery', tag: 'bread', from: '2027-01-01T00:00:00Z', to: '2027-02-01T00:00:00Z', cursor: 'next', limit: 10,
};
const resolution: Required<Resolution> = { outcome: 'posted', url: 'https://bsky.app/profile/bakery/post/1', note: 'Seen' };
const webhook: Required<NewWebhook> = { url: 'https://example.com/hook', brand_id: null, after_event_id: '1' };

it('calls every operation of the document, with every name it takes', async () => {
  const sent: Record<string, Set<string>> = {};
  const client = createClient({
    apiKey: 'ql_test',
    fetch: async (url, { method, headers, body } = {}) => {
      const { pathname, searchParams } = new URL(String(url));
      const names = (sent[`${method} ${decodeURIComponent(pathname)}`] ??= new Set());
      for (const name of searchParams.keys()) names.add(`query ${name}`);
      for (const name of new Headers(headers).keys()) if (name !== 'authorization' && name !== 'content-type') names.add(`header ${name}`);
      for (const name of Object.keys(JSON.parse(String(body ?? '{}')))) names.add(`body ${name}`);
      return Response.json({});
    },
  });

  const id = '{id}'; // as in the document's paths
  await client.channels.list();
  await client.channels.boards(id, { include_sections: true });
  await client.uploads.reserve('image');
  await client.posts.validate(post);
  await client.posts.create(post);
  await client.deliveries.list(query);
  await client.deliveries.get(id);
  await client.deliveries.validateEdit(id, edit);
  await client.deliveries.edit(id, edit);
  await client.deliveries.hold(id);
  await client.deliveries.release(id);
  await client.deliveries.cancel(id);
  await client.deliveries.retry(id);
  await client.deliveries.resolve(id, resolution);
  await client.webhooks.list();
  await client.webhooks.create(webhook);
  await client.webhooks.pause(id);
  await client.webhooks.resume(id);
  await client.webhooks.remove(id);
  await client.webhooks.deliveries(id, { cursor: 'next' });
  await client.webhooks.test(id);

  expect(sent).toEqual(documentedOperations());
  // The fields inside them are compared by the type check (npm run typecheck), whose error names the ones that differ.
  expectTypeOf<Drift>().toBeNever();
});

/** The package's type for every schema of the document. */
interface Types {
  Error: { error: Pick<SetToSendError, 'code' | 'message' | 'errors'> };
  Channel: Channel;
  PinterestSection: PinterestSection;
  PinterestBoard: PinterestBoard;
  Media: Media;
  DeliveryEdit: DeliveryEdit;
  Delivery: Delivery;
  Post: Post;
  Created: Created;
  Upload: Upload;
  DeliveryResult: DeliveryResult;
  ThreadProgress: ThreadPart[];
  DeliveryDetail: DeliveryDetail;
  WebhookEndpoint: WebhookEndpoint;
  WebhookDelivery: WebhookDelivery;
  WebhookAttempt: WebhookAttempt;
}

/** The document writes DeliveryDetail as DeliveryResult and more. */
type Schema<Name extends keyof Schemas> = Name extends 'DeliveryDetail'
  ? { properties: Schemas['DeliveryResult']['properties'] & Extract<Schemas['DeliveryDetail']['allOf'][number], { properties: object }>['properties'] }
  : Schemas[Name];

/** The names that only one side has, also inside its objects and lists. */
type Differing<S, T> = S extends { properties: infer Fields }
  ? | Exclude<keyof Fields, keyof T>
    | Exclude<keyof T, keyof Fields>
    | { [Name in keyof Fields & keyof T]: Differing<Fields[Name], NonNullable<T[Name]>> }[keyof Fields & keyof T]
  : [S, T] extends [{ items: infer Item }, (infer Part)[]] ? Differing<Item, Part> : never;

type Drift = { [Name in keyof Schemas]: Differing<Schema<Name>, Types[Name]> }[keyof Schemas];
