# Notes for agents working on this repository

This repository connects AI assistants to the hosted MCP server of Set to Send (`https://settosend.com/api/mcp`) and holds the source of `@settosend/sdk`. The server and the website are in another repository, which is private. Do not add their code here.

- **The skill exists twice.** `skills/set-to-send/SKILL.md` and `claude-plugin/skills/set-to-send/SKILL.md` have to be the same, because an installed Claude Code plugin holds only its own folder. Change the first one and copy it over the second.
- **The version is in three files:** `claude-plugin/.claude-plugin/plugin.json`, `gemini-extension.json` and `.cursor-plugin/plugin.json`. Raise all three when the plugin, the skill or a setting changes. `server.json` has the version of the MCP Registry entry, and `sdk/package.json` has its own.
- **No environment variable for the key in `claude-plugin/`,** also not in an example. The plugin asks for the key through `userConfig`. Claude's plugin directory holds back plugins that read a credential from the environment.
- **No keys anywhere,** also not expired ones.
- **Check the plugin** with `claude plugin validate claude-plugin --profile directory --strict`, and the marketplace file with `claude plugin validate . --strict`.
- **Check the package** with `npm ci` and `npm run check` in `sdk/`. `sdk/test/openapi.json` is a saved copy of https://settosend.com/api/v1/openapi. When the API changes, save it again, and the tests and the type check show what is missing in the package.
- Write facts about the server only when they are true of the live one. Its tools are described at https://settosend.com/developers/mcp.
