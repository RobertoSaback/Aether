# The agent thinks through the local Claude Code, on the user's subscription

The local server calls the Claude Code CLI installed on the machine in non-interactive mode (`claude -p`) for the chat and for Routines, using the subscription login instead of an API key. It is the only route the documentation supports for spending a subscription: the Agent SDK asks for an API key, and its documentation says not to offer claude.ai login in products built on it; Anthropic's cloud routines cannot reach local files.

## Consequences

- Aether only thinks while the computer is on and the login is valid. It is a local, single-user app and cannot be hosted for other people this way.
- Routines draw on the same subscription usage limit as ordinary Claude Code use, so their frequency is bounded.
- `ANTHROPIC_API_KEY` must not be set in the server's environment, or usage would be billed per token. The server removes it before spawning the CLI.
- Scheduling belongs to Aether itself. Running `claude -p` from a scheduler is not a documented recipe; it follows from headless mode.
- The server depends on the CLI's `stream-json` output format, which is the integration surface most likely to change.
