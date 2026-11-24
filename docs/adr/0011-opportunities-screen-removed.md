# The Opportunities screen is removed

Aether no longer has a screen, a routine or an API for finding job openings. The Agent can still search the web for them
when asked in the chat, and what the user decides to pursue becomes a Process on the Interviews screen.

The screen was built to work without connections ([ADR 0006](0006-opportunities-and-travel-without-connections.md)) and
said honestly what it could not know. In use that was most of it: a real search returned two postings and the Agent
could open neither, because job sites refuse automated reading. The connection that would have fed it was Upwork, which
we ruled out to protect the user's account ([ADR 0010](0010-no-automated-access-to-upwork.md)). A daily Routine spending
plan usage to return almost nothing is worse than no Routine.

## Considered options

- **Keep it until a source exists.** A screen that mostly reports what it could not confirm weakens the screens that work.
- **Fold the search into Interviews.** The search is the part that does not work; moving it does not fix it.

## Consequences

- `Opportunities/` notes already in a vault are left where they are and stay off the Prism; nothing reads them.
- The Work section of the Preferences stays in the note: the Agent reads it when the subject is work.
- The morning brief no longer reports new Opportunities; two Routines remain (dossier, brief).
- `/opportunities` redirects to `/interviews`.
