---
name: set-to-send
description: Schedules Bluesky and Pinterest posts with Set to Send (settosend.com), after the user has approved each one there. Use it when the user wants to write, schedule, hold or cancel a social media post, or asks whether a post went out.
---

# Set to Send

Set to Send publishes posts to the user's own Bluesky and Pinterest accounts at the times they choose. You prepare a post with the tools of the `set-to-send` MCP server. The user approves it on settosend.com, and only then can you schedule it. No tool approves a post. That is on purpose, so never look for a way around it, such as calling the API yourself with the user's key.

## Schedule a post

1. **Find the account.** Call `accounts_list`. Each account has an `account_key`, a `destination` (the network) and `capabilities` with its limits. When several accounts fit, ask the user which one they mean. An account with `needs_reconnect` or without `enabled` cannot post: send the user to https://settosend.com/settings/networks.
2. **Find the board,** for a Pin. Call `pinterest_boards_list` with the `account_key`. Use the `id` of the board that the user names.
3. **Settle the text and the time** with the user. `publish_at` takes a time with `Z` or an offset, such as `2027-03-01T08:00:00-05:00`. It also takes `next_slot`, the next free one of the posting times the user has set for the account. Leave at least 20 minutes, because the user still has to approve the post.
4. **Make a preview** with `posts_preview`. Nothing is scheduled yet.
5. **Ask for the approval.** Give the user the `review_url` from the answer. They open it while signed in to Set to Send as the owner of the account, see the exact accounts, text, files and times, and press "Approve this exact request". Tell them that the link works for 15 minutes.
6. **Schedule it.** When the user says that they have approved it, call `previews_commit` with the `preview_id` and the `payload_hash`. The answer holds the id of each delivery.

An approval counts only for the exact preview the user saw. If anything changes, even one word, make a new preview.

## What a post looks like

```json
{
  "post": {
    "label": "Rye bread",
    "deliveries": [
      {
        "account_key": "bakery",
        "kind": "text",
        "caption": "Fresh rye bread from 8 tomorrow.",
        "publish_at": "2027-03-01T08:00:00-05:00"
      },
      {
        "account_key": "bakery-pins",
        "kind": "pin",
        "title": "Rye bread, step by step",
        "caption": "Our recipe for a 1 kg loaf.",
        "link_url": "https://example.com/rye-bread",
        "publish_at": "next_slot",
        "options": { "boardId": "123456789012345678" },
        "media": [{ "type": "image", "media_id": "00000000-0000-4000-8000-000000000000", "alt": "A loaf of rye bread on a wooden board" }]
      }
    ]
  }
}
```

A post has one delivery for each account, 20 at most. With `"held": true` a delivery waits until the user releases it.

| Network | `kind` | What it takes |
| --- | --- | --- |
| Bluesky | `text` | `caption`, up to 300 characters |
| Bluesky | `text`, as a thread | `options.threadParts` with 2 to 20 texts. The `caption` must equal the first one. No files, link or comments |
| Bluesky | `link` | `caption` and `link_url`. Optional: `title`, `options.linkDescription` and one image with `"cover": true` |
| Bluesky | `image` | `caption` and 1 to 4 images |
| Bluesky | `video` | `caption` and one video, up to 10 minutes and 300 MB |
| Pinterest | `pin` | One image, or one video of 4 seconds to 15 minutes. `options.boardId` (or `options.boardName`) is required. `caption` up to 800 characters, `title` up to 100. Optional: `link_url`, `options.boardSectionId`, and for a video one image with `"cover": true` |

On Bluesky, `first_comment` and up to 4 `follow_up_comments` (300 characters each) are posted as replies. Pinterest takes no comments. Write an `alt` text for every image, up to 2,000 characters on Bluesky and 500 on Pinterest. If you are not sure what an image shows, ask the user.

TikTok and other networks are not available through these tools.

## Files

- **A file on the user's computer:** call `media_reserve_upload` with the kind `image` (JPEG, up to 8 MB) or `video` (MP4, up to 500 MB). Send the file with an HTTP PUT to `upload.url`, with exactly the headers in `upload.headers`, within 30 minutes. Never send the API key to that address. Then use the `media_id` in the delivery.
- **A file on the web:** `media_import`, or a `url` in `media` instead of a `media_id`, works only for hosts that Set to Send allows. When it is refused, ask the user for the file and upload it as above.

Use only files the user has given you or agreed to.

## After scheduling

`deliveries_get` and `deliveries_list` show what became of a post.

| `state` | Meaning |
| --- | --- |
| `queued`, `preparing` | It waits for its time |
| `handing_off`, `accepted` | It is on its way, or the network has taken it |
| `live` | It is posted. `remote_url` is its address. When `removed_at` is set, the post has since been deleted on its network and has no address any more. Tell the user, and do not post it again by yourself |
| `failed` | It did not go out this time and will be tried again |
| `needs_attention` | It has stopped. `last_error` says why. Unless that makes clear that nothing was posted, do as for `uncertain` |
| `uncertain` | It may have been posted. Do not schedule it again, or it could appear twice. Ask the user to look at the account, then open the post at https://settosend.com/posts and follow what it says there |
| `cancelled` | It was cancelled |

`deliveries_hold` and `deliveries_cancel` work at once and without an approval page, so call them only when the user asks for it. To release a held post whose time is still ahead, call `deliveries_release_preview` and give the user the `review_url`. After their approval, call `previews_commit` with `preview.id` as the `preview_id` and with `preview.payload_hash`.

## When a tool refuses

The answer has `"ok": false` and a `code`.

| `code` | What to do |
| --- | --- |
| `invalid` | `errors` lists the problems of each delivery. Fix them and make a new preview |
| `human_approval_required` | The user has not approved the preview yet. Ask them, and do not repeat the call in a loop |
| `preview_expired` | More than 15 minutes have passed. Make a new preview |
| `preview_changed`, `account_changed`, `delivery_changed` | Something changed after the preview. Make a new one |
| `media_changed` | A file is no longer there. Upload or import it again, then make a new preview |
| `preview_limit` | 30 previews are open. Wait until some have expired |
| `plan_limit` | The free plan's posts for this month are used up. The user can wait for the next month or look at https://settosend.com/pricing |
| `rate_limited` | Wait a minute and try once more. After 60 new posts in an hour, the wait is longer |
| `media_import_limit` | More than 10 file addresses in one preview. Import or upload the others first |
| `media_refused` | A file was refused. `message` gives the reason |
| `forbidden` | The API key does not have the permission for this |
| `wrong_state` | The delivery can no longer be changed in this way. Read it with `deliveries_get`. From `pinterest_boards_list` it means that the account is switched off |
| `not_found` | There is nothing with this id, or it belongs to a project the key cannot use |

When the server answers with HTTP 401, the API key is missing, wrong, expired or revoked. The user can make a new one at https://settosend.com/settings/networks#api-keys. Never ask them to paste a key into the chat, and never print one.
