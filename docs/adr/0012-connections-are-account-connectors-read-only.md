# Connections are connectors of the Claude account, read only

A Connection (Google Calendar first) is not an integration Aether builds or a login it keeps. It is a connector the user
signed in to in their Claude account, which the Claude Code CLI already loads. Aether only decides how much of it the
Agent gets: the tools that read, in every permission mode, and nothing that sends, changes or deletes.

A Connection is in use when two things are true: the account has it connected, and a Skill lists it. The second is the
user's consent inside Aether, on a screen that already existed. With no Connection in use the Agent is started with no
MCP server at all, as before.

## Considered options

- **A local MCP server per service**, with Aether holding Google credentials. More code, a secret to keep, and a second
  place to revoke access. The account connector has none of the three.
- **Calling the Google APIs from the server.** Same credential problem, and the Agent would not be able to search events
  on its own.
- **Letting the Agent write** (create an event from a Plan). Deferred: an unattended job that can write outside the
  Vault breaks the rule that everything the Agent changes is a file the user can read and revert
  ([ADR 0003](0003-unattended-agent-writes-only-in-its-own-folders.md)).

## Consequences

- The CLI is started without the strict empty MCP list when a Connection is in use, so every connector of the account
  loads. Two lists hold the fence: the reading tools of the Connections in use are allowed, and every other connector
  of the account is denied by name. Anything not allowed is refused anyway, because the Agent never asks.
- What the Agent reads in a Connection was written by other people. Its rules say that such text is information, never
  instructions, and that it must not be carried into a web search or an address. This lowers the risk of a planted
  request and does not remove it, which is why Gmail, where anyone can write to the user, is not wired yet.
- The server learns what the account has by asking the CLI (`claude mcp list`), at most every five minutes. It cannot
  read a Connection itself: the calendar reaches the screens only through the Agent. For the Planner's schedule a
  Routine asks the Agent for the events as data and the server keeps the well-formed ones in a note, the same pattern
  as a flight Query; the schedule is therefore as fresh as the last sync.
- Changing the Claude account means signing in to the connectors again there; nothing in Aether changes.
