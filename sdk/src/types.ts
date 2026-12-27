// What the API takes and answers, under the API's own names (https://settosend.com/api/v1/openapi). In an answer every
// field is there unless it is marked optional. Times are ISO 8601 text. The ids of accounts, posts, deliveries, files,
// projects and webhooks are UUIDs.

export type DeliveryKind = 'text' | 'link' | 'image' | 'carousel' | 'video' | 'reel' | 'story' | 'pin' | 'document';
export type MediaKind = 'image' | 'video' | 'document';

// ---- accounts ---------------------------------------------------------------------------------------------------

/** A connected account. */
export interface Channel {
  id: string;
  /** The account's short name. A delivery, and the `account` filter, name the account by it. */
  account_key: string;
  /** The network, such as `bluesky` or `pinterest`. */
  destination: string;
  name: string | null;
  handle: string | null;
  /** The short name of the project the account is in. */
  brand: string | null;
  enabled: boolean;
  needs_reconnect: boolean;
  capabilities: {
    kinds: DeliveryKind[];
    /** The longest comment, or null when the network takes none from the API. */
    comment_max: number | null;
    caption_max: number;
    alt_max: number | null;
    title_max: number | null;
    title_kinds: DeliveryKind[];
    follow_ups_max: number;
    /** The most parts of a text thread, or 0 when the network has none. */
    thread_max: number;
    supports_boards: boolean;
    supports_like: boolean;
  };
}

export interface PinterestSection {
  id: string;
  name: string;
}

export interface PinterestBoard {
  id: string;
  name: string;
  privacy: string | null;
  /** Empty when the board has no sections. Left out when they were not asked for, could not be read, or the board is not among the first 25. */
  sections?: PinterestSection[];
}

export interface ChannelBoards {
  channel_id: string;
  account_key: string;
  boards: PinterestBoard[];
}

// ---- making a post ----------------------------------------------------------------------------------------------

/** One post: the same thing for one or more accounts, with one delivery for each. */
export interface Post {
  /** The short name of the post's project. */
  brand?: string | null;
  label?: string;
  tags?: string[];
  deliveries: Delivery[];
}

/** What goes to one account, and when. */
export interface Delivery extends DeliveryEdit {
  account_key: string;
  /**
   * The `id` of the account, from the time it was chosen. The API then refuses the post when the short name has come to belong to
   * another account.
   */
  expected_channel_id?: string;
  kind: DeliveryKind;
  /** A time with `Z` or an offset, or `next_slot` for the account's next free posting time. */
  publish_at: string;
  /** True keeps it waiting until it is released. */
  held?: boolean;
  /**
   * Your own reference. The API refuses a delivery whose reference another one in your whole Set to Send account has, also one in
   * the same post.
   */
  source_ref?: string | null;
}

/**
 * What can be changed until Set to Send starts to prepare a delivery, up to 30 minutes before its time. A field that is left out
 * keeps its value. `media` and `options` replace everything that was there.
 */
export interface DeliveryEdit {
  caption?: string;
  title?: string | null;
  link_url?: string | null;
  first_comment?: string | null;
  /** Up to 4 more comments. They need a `first_comment`. */
  follow_up_comments?: string[];
  options?: DeliveryOptions;
  /** A time with `Z` or an offset. */
  publish_at?: string;
  /** True likes the post from its own account once it is live. */
  like?: boolean;
  media?: Media[];
}

/** One file: an upload, or an address on a host the API accepts files from. */
export type Media = { alt?: string | null; cover?: boolean } & (
  | { media_id: string; type?: MediaKind; url?: never }
  | { type: MediaKind; url: string; media_id?: never }
);

/** Settings that belong to one network. The API checks them against the delivery's account. */
export interface DeliveryOptions {
  /** Pinterest: the board. A Pin needs this or `boardName`. */
  boardId?: string;
  /** Pinterest: the board, by its name. */
  boardName?: string;
  /** Pinterest: a section of the board. */
  boardSectionId?: string;
  /** Bluesky: up to 3 language tags, such as `en`. */
  langs?: string[];
  /** Bluesky and LinkedIn: the text on a link's card. */
  linkDescription?: string;
  /** Bluesky: 2 to 20 texts, posted as a thread. The caption must equal the first. */
  threadParts?: string[];
  /** Instagram: also show a reel or video in the profile's feed. */
  shareToFeed?: boolean;
  /** Instagram: up to 3 usernames. */
  collaborators?: string[];
  /** Instagram: a place. */
  locationId?: string;
  /** Instagram: usernames to tag on one photo or a story. */
  userTags?: string[];
  /** Instagram: usernames to tag, one list for each item of a carousel. */
  userTagsByPhoto?: string[][];
  /** Threads: who can reply. */
  replyControl?: 'everyone' | 'accounts_you_follow' | 'mentioned_only';
  /** Threads and LinkedIn: 2 to 4 choices of a poll. */
  pollChoices?: string[];
  /** Threads: a topic, without `#`. */
  topicTag?: string;
  /** LinkedIn: the question of a poll. */
  pollQuestion?: string;
  /** LinkedIn: how long a poll is open. */
  pollDuration?: 'ONE_DAY' | 'THREE_DAYS' | 'SEVEN_DAYS' | 'FOURTEEN_DAYS';
  /** YouTube: who can see the video. Required there. */
  privacyStatus?: 'public' | 'unlisted' | 'private';
  /** YouTube: whether the video is made for children. Required there. */
  madeForKids?: boolean;
  /** YouTube: a category id. */
  categoryId?: string;
  /** Google Business Profile: the button. */
  callToActionType?: 'BOOK' | 'ORDER' | 'SHOP' | 'LEARN_MORE' | 'SIGN_UP' | 'CALL';
  /** Google Business Profile: the language of the post. */
  languageCode?: string;
  /** Mastodon: who can see the post. */
  visibility?: 'public' | 'unlisted' | 'private';
  /** Mastodon: hide the files behind a warning. */
  sensitive?: boolean;
  /** Mastodon: the content warning. */
  spoilerText?: string;
  /** Mastodon: the language of the post. */
  language?: string;
  /** X: who can reply. */
  replySettings?: 'everyone' | 'mentionedUsers' | 'following' | 'subscribers' | 'verified';
}

/** The answer to a post that was made now or before (`replayed`). The ids are null when it was only checked. */
export interface Created<Id extends string | null = string> {
  post_id: Id;
  validated_only: boolean;
  replayed: boolean;
  deliveries: { id: Id; account_key: string; publish_at: string }[];
}

/** A place reserved for one file. `uploads.send` takes all of it. */
export interface Upload {
  media_id: string;
  type: MediaKind;
  pathname: string;
  content_type: string;
  max_bytes: number;
  /** The file has to be sent before this time. */
  expires_at: string;
  /** What a delivery's `media` takes, once the file is sent. */
  media: { type: MediaKind; media_id: string };
  upload: { method: 'PUT'; url: string; headers: Record<string, string> };
}

// ---- deliveries -------------------------------------------------------------------------------------------------

export interface DeliveryQuery {
  /** One state, or several with commas between them. */
  state?: string;
  /** The account's short name. */
  account?: string;
  tag?: string;
  /** Publish time from here on. */
  from?: string;
  /** Publish time before this. */
  to?: string;
  /** The `next_cursor` of the page before. */
  cursor?: string | null;
  /** 1 to 200. The API gives 50 when it is left out. */
  limit?: number;
}

export interface DeliveryResult {
  id: string;
  post_id: string;
  post_label: string;
  account_key: string;
  destination: string;
  channel_name: string | null;
  brand: string | null;
  caption: string;
  kind: DeliveryKind;
  publish_at: string;
  /**
   * `queued`, `preparing`, `handing_off` (being sent), `accepted` (the network took it), `live`, `unverifiable` (the network took
   * it and cannot be asked about it), `failed` (will be tried again), `uncertain` (it may have posted, so it is never sent
   * again), `needs_attention` (stopped, `last_error` says why) or `cancelled`.
   */
  state: string;
  held: boolean;
  last_error: string | null;
  /** The address of the post, once it is known. Null again once `removed_at` is set. */
  remote_url: string | null;
  /** When the post was deleted on its network, or found to be gone from it. `state` stays as it was. */
  removed_at: string | null;
  tags: string[];
  media_count: number;
  comment_state: string;
  like: boolean;
  like_state: string;
  like_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeliveryDetail extends DeliveryResult {
  title: string | null;
  link_url: string | null;
  first_comment: string | null;
  follow_up_comments: string[];
  options: DeliveryOptions;
  step: string | null;
  /** Only for a text thread. */
  thread_progress?: ThreadPart[];
  counters: { prepare_failures: number; submit_attempts: number; comment_tries: number };
  submitted_at: string | null;
  accepted_at: string | null;
  verified_at: string | null;
  media: { media_id: string; role: string; position: number; alt: string | null; type: MediaKind; deleted: boolean }[];
  follow_ups: { text: string; state: string }[];
  attempts: {
    id: string;
    op: 'submit' | 'comment' | 'follow_up';
    started_at: string;
    finished_at: string | null;
    outcome: string | null;
    detail: string | null;
    abandoned: boolean;
  }[];
  events: { id: string; at: string; kind: string; detail: string }[];
}

export interface ThreadPart {
  part: number;
  state: 'in_flight' | 'confirmed' | 'refused' | 'uncertain';
  uri: string | null;
  url: string | null;
}

/** The answer to an edit that was made now or before (`replayed`), or only checked (`validated_only`). */
export interface Edited {
  id: string;
  post_id: string;
  account_key: string;
  publish_at: string;
  validated_only: boolean;
  replayed: boolean;
  /** What this call changed, in words. Always empty when it was only checked, or a repeat of an earlier edit. */
  changed: string[];
}

/** Where a delivery stands after an action. */
export interface DeliveryState {
  id: string;
  state: string;
}

/** What you found on the network about a delivery that may have posted. */
export interface Resolution {
  outcome: 'posted' | 'not_posted';
  /** The address of the post on its network. */
  url?: string;
  note?: string;
}

/** What is wrong with one delivery of a refused post. Without an `index`, it is about the post itself. */
export interface DeliveryProblem {
  index: number | null;
  account_key: string | null;
  problems: string[];
}

// ---- webhooks ---------------------------------------------------------------------------------------------------

export interface NewWebhook {
  /** A public HTTPS address. Redirects are not followed. */
  url: string;
  /**
   * The id (a UUID) of a project, not its short name: only its events are sent. It is the `brand_id` in the project's events. With a
   * key limited to one project, leave it out.
   */
  brand_id?: string | null;
  /** The `source_event_id` of an event, a number as text: also send the events after it. Without it, only new events are sent. */
  after_event_id?: string;
}

export interface WebhookEndpoint {
  id: string;
  brand_id: string | null;
  url: string;
  paused: boolean;
  created_at: string;
  event_cursor: string;
}

/** One event on its way to a webhook. */
export interface WebhookDelivery {
  id: string;
  source_event_id: string | null;
  state: 'pending' | 'sending' | 'delivered' | 'failed';
  attempts: number;
  next_attempt_at: string;
  last_status: number | null;
  last_error: string | null;
  delivered_at: string | null;
  created_at: string;
}

export interface WebhookAttempt {
  /** The `id` of the WebhookDelivery. */
  outbox_id: string;
  attempt: number;
  started_at: string;
  finished_at: string | null;
  status: number | null;
  error: string | null;
}

/** What a webhook receives. */
export type WebhookEvent = DeliveryEvent | TestEvent;

export interface DeliveryEvent {
  /** The same each time this event is sent again. */
  id: string;
  /** `delivery.` and one of attempt, prepare, submit, outcome, verify, comment, recovery, resolution or note. */
  type: `delivery.${string}`;
  created_at: string;
  source_event_id: string;
  data: {
    delivery_id: string;
    post_id: string;
    account_key: string;
    destination: string;
    brand_id: string | null;
    /** The delivery's state at `observed_at`, which is later than the event itself. */
    state: string;
    held: boolean;
    publish_at: string;
    /** Null before the post is out and once `removed_at` is set. */
    remote_url: string | null;
    /** When the post was deleted on its network, or found to be gone from it. `state` stays as it was. */
    removed_at: string | null;
    observed_at: string;
  };
}

/** What `webhooks.test` sends. */
export interface TestEvent {
  id: string;
  type: 'webhook.test';
  created_at: string;
  data: { test: true };
}
