# Set to Send for Claude Code

[Set to Send](https://settosend.com) publishes posts to Bluesky and Pinterest at the times you choose. With this plugin, Claude can prepare those posts for you. You approve each one on settosend.com, and only then can the plugin's tools schedule it. None of the tools can approve a post.

## Set it up

1. Make an account at [settosend.com](https://settosend.com/signin) and connect your Bluesky account or your Pinterest business account. The free plan has 10 posts a month and includes everything the plugin needs.
2. Open [Networks, API keys](https://settosend.com/settings/networks#api-keys) and make a key with "Read the queue" and "Create posts". Add "Cancel or hold posts, and say whether one went out" if Claude should also be able to hold, release and cancel posts. You can limit the key to one project.
3. Install the plugin in Claude Code. It asks for the key and keeps it in Claude Code's credential store.

```
/plugin marketplace add SamWylde/settosend-mcp
/plugin install set-to-send@settosend
```

## What you can ask for

- "Schedule a Bluesky post for tomorrow at 9: fresh bread from 8."
- "Pin bread.jpg to my Recipes board on Saturday morning."
- "Did everything go out last week?"
- "Hold tomorrow's post."

## You approve each post

Claude sends the finished post to Set to Send as a preview and gives you a link. The page behind it opens for the owner of the account and shows the exact accounts, text, files and times. When you press "Approve this exact request" and tell Claude, it schedules exactly that. A preview works for 15 minutes, and a post that changes needs a new one.

Holding or cancelling a waiting post works at once, without that page.

The page is for the plugin's tools. A program that has your key can also schedule posts through the Set to Send API, and that needs no approval, so treat the key like a password.

## What the plugin connects to

The plugin adds one MCP server, `https://settosend.com/api/mcp`, and one skill that explains to Claude how to use it. Both come from Set to Send. The plugin has no hooks and no program of its own that runs on your computer.

Each call to a tool carries your API key and what Claude passes to it, such as the text, accounts and times of a post. A photo or video from your computer goes straight to Set to Send's file storage at Vercel (`vercel.com`), without your API key. The rest of your conversation is not sent. A file gets a random address as soon as it is uploaded, even if you never approve the post. The address is not listed anywhere public, but anyone who has it can open the file until it is deleted. The [Privacy Policy](https://settosend.com/privacy) and the [Terms](https://settosend.com/terms) apply.

To stop access at any time, revoke the key on the same page where you made it.

## Support

Write to support@settosend.com, or see the [Help page](https://settosend.com/help). The tools are described at [settosend.com/developers/mcp](https://settosend.com/developers/mcp).
