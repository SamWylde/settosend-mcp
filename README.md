<img src="logo.png" alt="" width="72" height="72">

# Set to Send for AI assistants

[Set to Send](https://settosend.com) publishes posts to Bluesky and Pinterest at the times you choose. With the files here, an AI assistant can prepare those posts for you. You approve each one on settosend.com, and only then can the assistant's tools schedule it. None of the tools can approve a post.

The MCP server is hosted at `https://settosend.com/api/mcp`, so there is nothing to run on your own computer. This repository has the files that connect an assistant to it, and the source of [`@settosend/sdk`](sdk), an npm package for programs that use the API directly. The code of the website is not here.

## Before you start

1. Make an account at [settosend.com](https://settosend.com/signin) and connect your Bluesky account or your Pinterest business account. The free plan has 10 posts a month and includes the MCP server and the API.
2. Open [Networks, API keys](https://settosend.com/settings/networks#api-keys) and make a key with "Read the queue" and "Create posts". Add "Cancel or hold posts, and say whether one went out" if the assistant should also be able to hold, release and cancel posts. You can limit the key to one project.
3. For clients that read the key from an environment variable, save it as `SETTOSEND_API_KEY`.

## Connect your assistant

### Claude Code

```
/plugin marketplace add SamWylde/settosend-mcp
/plugin install set-to-send@settosend
```

Claude Code asks for the key and keeps it in its credential store. The [plugin](claude-plugin) adds the server and a skill that explains to Claude how to use it.

### Codex

```sh
codex mcp add set-to-send --url https://settosend.com/api/mcp --bearer-token-env-var SETTOSEND_API_KEY
```

### Gemini CLI

```sh
gemini extensions install https://github.com/SamWylde/settosend-mcp
```

Gemini CLI asks for the key during the installation.

### Cursor and Grok Build

Add the server to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "set-to-send": {
      "url": "https://settosend.com/api/mcp",
      "headers": {
        "Authorization": "Bearer ${env:SETTOSEND_API_KEY}"
      }
    }
  }
}
```

For Grok Build in a terminal, install this repository as a plugin. It brings the server and the skill, and it reads the key from `SETTOSEND_API_KEY`:

```sh
grok plugin install https://github.com/SamWylde/settosend-mcp --trust
```

Or add only the server. The single quotes make it save the name of the variable and not the key:

```sh
grok mcp add --transport http set-to-send https://settosend.com/api/mcp --header 'Authorization: Bearer ${SETTOSEND_API_KEY}'
```

### Kiro

[![Add to Kiro](https://kiro.dev/images/add-to-kiro.svg)](https://kiro.dev/launch/mcp/add?name=set-to-send&config=%7B%22url%22%3A%22https%3A%2F%2Fsettosend.com%2Fapi%2Fmcp%22%2C%22headers%22%3A%7B%22Authorization%22%3A%22Bearer%20%24%7BSETTOSEND_API_KEY%7D%22%7D%7D)

The link reads the key from `SETTOSEND_API_KEY`. In Kiro, choose "Review Full Config" and then "Install MCP Server", and allow that variable when Kiro asks.

### GitHub Copilot in VS Code, and Copilot CLI

Add the server to `~/.copilot/mcp-config.json`, or to `.mcp.json` in a workspace:

```json
{
  "mcpServers": {
    "set-to-send": {
      "type": "http",
      "url": "https://settosend.com/api/mcp",
      "headers": {
        "Authorization": "Bearer ${SETTOSEND_API_KEY}"
      },
      "tools": ["*"]
    }
  }
}
```

### Cline

Ask Cline to follow [llms-install.md](llms-install.md), or run:

```sh
cline mcp add set-to-send https://settosend.com/api/mcp --transport http
```

Choose "Static headers" when Cline asks, and enter `Authorization: Bearer` followed by your key.

### Other clients

Any MCP client works that supports Streamable HTTP and lets you set a header:

| Setting | Value |
| --- | --- |
| Address | `https://settosend.com/api/mcp` |
| Header | `Authorization: Bearer YOUR_API_KEY` |

The server has no OAuth sign-in, so clients that offer only that cannot connect. It also refuses requests that the page of another website sends from a browser.

## From idea to post

1. You tell the assistant what to post, where and when. For example: "Pin bread.jpg to my Recipes board on Saturday morning."
2. The assistant sends the finished post to Set to Send as a preview and gives you a link.
3. You open the link while signed in as the owner of the account and see the exact accounts, text, files and times. If they are right, press "Approve this exact request".
4. You tell the assistant, and it schedules exactly what you approved.

A preview works for 15 minutes and for one post. When anything in the post changes, it needs a new preview and a new approval. If a key has the permission to hold and cancel posts, those two work at once, without a preview.

### What the approval covers

The approval page is for the assistant's tools. A program that has your key can also schedule posts through the [API](sdk), and that needs no approval. So treat the key like a password, and give it only to assistants and programs you trust. An assistant that may run commands on your computer can read environment variables too.

## Tools

| Tool | What it does | Permission |
| --- | --- | --- |
| `accounts_list` | Lists the accounts the key can use, and what each one takes | `posts:read` |
| `pinterest_boards_list` | Lists the boards of a Pinterest account | `posts:read` |
| `media_reserve_upload` | Reserves a place for a photo or video from your computer | `posts:create` |
| `media_import` | Copies a file from a web address to Set to Send, for the hosts it allows | `posts:create` |
| `posts_preview` | Checks a post and makes the preview you approve | `posts:create` |
| `previews_commit` | Schedules or releases what you approved | `posts:create` or `posts:manage` |
| `deliveries_list` | Lists posts with their times and states | `posts:read` |
| `deliveries_get` | Shows one post, its address on the network and its history | `posts:read` |
| `deliveries_hold` | Keeps a waiting post back | `posts:manage` |
| `deliveries_release_preview` | Makes the preview for releasing a held post | `posts:manage` and `posts:read` |
| `deliveries_cancel` | Cancels a post that has not gone out | `posts:manage` |

On the page where you make a key, `posts:read` is "Read the queue", `posts:create` is "Create posts", and `posts:manage` is "Cancel or hold posts, and say whether one went out".

A post to several accounts has one delivery for each account. The [skill](skills/set-to-send/SKILL.md) describes the fields of a post, the limits of each network and what to do when a tool refuses.

## What Set to Send receives

Each call to a tool carries your API key and what the assistant passes to it, such as the text, accounts and times of a post. A photo or video from your computer goes straight to Set to Send's file storage at Vercel (`vercel.com`), without your API key. The rest of your conversation is not sent. A file gets a random address as soon as it is uploaded, even if you never approve the post. The address is not listed anywhere public, but anyone who has it can open the file until it is deleted. The [Privacy Policy](https://settosend.com/privacy) and the [Terms](https://settosend.com/terms) apply. To end an assistant's access, revoke its key on the page where you made it.

## What is in this repository

| Path | What it is for |
| --- | --- |
| [`claude-plugin/`](claude-plugin) | The Claude Code plugin, listed in `.claude-plugin/marketplace.json` |
| `gemini-extension.json` | The Gemini CLI extension |
| `.cursor-plugin/`, `.mcp.json` | The plugin for Cursor and Grok Build, and the settings for clients that read `.mcp.json` |
| [`skills/set-to-send/`](skills/set-to-send/SKILL.md) | The instructions for the assistant, the same ones as in the Claude Code plugin |
| [`llms-install.md`](llms-install.md) | Steps for an assistant that sets up the server for you |
| `server.json` | The server's entry in the [MCP Registry](https://registry.modelcontextprotocol.io) |
| [`sdk/`](sdk) | The source of `@settosend/sdk` |

## Support

Write to support@settosend.com, also when you find a security problem.

## License

[MIT](LICENSE)
