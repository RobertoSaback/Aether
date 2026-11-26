# Security

Aether runs on one machine, for one user, over that user's personal notes. This page says what protects them and what
does not.

## What is enforced

- **The server listens on `127.0.0.1` only** and refuses a request whose `Host` or `Origin` is not `localhost`, which
  keeps other websites and DNS rebinding out. There is no login: whoever can use the machine as this user can use Aether.
- **What the agent may touch is decided by allow-lists given to the Claude Code CLI, not by the prompt.** Three modes:
  in a chat it may edit the vault; unattended, only its own folders; for data jobs it has no writing tool. There is no
  shell in any mode ([ADR 0003](docs/adr/0003-unattended-agent-writes-only-its-own-files.md)).
- **Your Claude Code setup is not loaded.** A job starts with no MCP server, no user settings and no slash commands,
  unless a connection is in use; then only that connector's reading tools are allowed and every other connector is
  denied by name ([ADR 0012](docs/adr/0012-connections-are-account-connectors-read-only.md)).
- **No API key reaches the agent.** `ANTHROPIC_API_KEY` is removed from its environment, so usage stays on the subscription.
- **Aether holds no credential.** A connection is a connector of the Claude account; revoking it is done there.
- **What comes from outside is checked before it is written.** Data the agent returns is validated field by field, and
  text from a calendar is reduced to plain text before it enters a note.
- **The server does not overwrite an edit it did not read**
  ([ADR 0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md)), and with the history on, every job
  can be undone ([ADR 0014](docs/adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md)).

Each of these is a test in [tests/](tests); the README lists [which claim is tested where](README.md#tests).

## What is not

- **Planted instructions.** A web page or a calendar event can carry text written to steer the agent. Its rules say such
  text is information and never instructions, and the allow-lists limit what a steered agent could do, but a rule in a
  prompt is not a guarantee. This is why Gmail is not wired in.
- **Other users of the same machine account**, and anything that can already read your home folder.
- **What leaves the machine.** The agent's work goes to Anthropic through Claude Code, web searches go to the web, and
  the Planner sends rounded coordinates or a city name to Open-Meteo. For each company you watch, the server asks that
  company's hiring service (Greenhouse, Ashby or Lever) for its public list of postings: only the board's name is sent,
  and the address is built from a fixed host, never from text in a note. Nothing else is sent anywhere.

## Reporting a problem

Please use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability) instead of a
public issue.
