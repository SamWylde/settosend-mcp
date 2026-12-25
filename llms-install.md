# Set up the Set to Send MCP server

These steps are for an AI assistant that adds the server for its user, for example in Cline.

The server is hosted at `https://settosend.com/api/mcp`. There is nothing to clone, build or run.

## 1. Ask the user to make an API key

The user needs an account at https://settosend.com with a connected Bluesky account or Pinterest business account. They make the key at https://settosend.com/settings/networks#api-keys with "Read the queue" and "Create posts", and also "Cancel or hold posts, and say whether one went out" if you should be able to hold, release and cancel posts.

Never ask for the key in the chat, and never print it. The user enters it into the settings file or an environment variable themselves, once you have done step 2. It must not end up in a file that is committed.

## 2. Add the server

For Cline, add this to `cline_mcp_settings.json`, and keep the servers that are already there. Cline's command line tool has that file at `~/.cline/data/settings/cline_mcp_settings.json`; make it if it isn't there yet. In the editor extension, the user opens it under "MCP Servers", "Configure", "Configure MCP Servers".

```json
{
  "mcpServers": {
    "set-to-send": {
      "type": "streamableHttp",
      "url": "https://settosend.com/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_KEY"
      },
      "disabled": false
    }
  }
}
```

Then ask the user to replace `YOUR_API_KEY` in that file with their key, and wait until they say that it is done.

Other clients use the same address and header. The [README](https://github.com/SamWylde/settosend-mcp#connect-your-assistant) has the settings for each one.

## 3. Check it

Call `accounts_list`. It lists the accounts that the key can use and posts nothing.

- HTTP 401: the key is missing, wrong, expired or revoked.
- An empty list: no account is connected yet, or the key is limited to a project without accounts. The user connects accounts at https://settosend.com/settings/networks.

## 4. Before you schedule anything

Read https://raw.githubusercontent.com/SamWylde/settosend-mcp/main/skills/set-to-send/SKILL.md. In short: `posts_preview` makes a preview, the user approves it at the `review_url` while signed in to Set to Send as the owner of the account, and `previews_commit` schedules it. No tool can approve a post for the user.
