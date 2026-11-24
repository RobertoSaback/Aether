# Unattended, the agent writes only to its own folders

During a Routine the Agent can read the whole Vault but can only create and change files in its own folders (`Aether/` and the Dossiers). Changes to the user's notes become Proposals, which only take effect once accepted on screen; the Agent never deletes notes. In the chat, with the user present, it may edit whatever it is asked to. We chose this because a silent mistake made overnight on personal notes is costly and hard to notice.

In neither case does the Agent run commands on the computer or touch files outside the Vault: it reads and edits notes, searches the web and uses Connections. Aether is a notes assistant, not a terminal.

## How it is enforced

Not by the prompt. Each job spawns the CLI with a tool list and an allow-list of paths, in `dontAsk` mode, so anything outside the list is denied by Claude Code itself:

| Mode | Used by | Tools | Write access |
| --- | --- | --- | --- |
| Chat | Chat, on-demand dossier | Read, Glob, Grep, Edit, Write, WebSearch, WebFetch | The whole Vault |
| Unattended | The dossier routine | Same | `Aether/**` and `Interviews/**/Dossier.md` |
| Read-only | Searches, travel queries, morning brief | Read, Glob, Grep, WebSearch, WebFetch | None; the server writes the result |

All three were tested by asking the agent to break the rule.
