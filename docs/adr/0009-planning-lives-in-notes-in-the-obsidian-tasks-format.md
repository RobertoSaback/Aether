# Planning lives in Notes, in the Obsidian Tasks format

The Planner needs Tasks with a date and a duration, Blocks of time, weekly Goals and the Agent's Plan. We keep all of
them as lines and sections of Notes, with no data file of its own: a Task is a checkbox line in any Note, written the way
the Obsidian Tasks plugin writes it (`- [ ] Write the proposal (45m) 📅 2026-11-25`); Blocks, focus time and the Plan
are sections of a day note; Goals are headings of a week note, each with a tag that Tasks elsewhere can carry.

## Considered options

- **A planner data file** (JSON or one big note): simpler to read and write from the server, but it would be a second
  source of truth next to the Vault ([ADR 0001](0001-vault-as-the-source-of-truth.md)), and tasks already written inside
  Projects would have to be copied into it.
- **Our own line syntax**: free to design, but it would break for anyone who already uses the Tasks plugin, and the
  notes would stop being readable there.

## Consequences

- Checking a box on the Planner edits the line in the Note it came from, so the server must find and rewrite one line
  without touching the rest of the Note.
- Nothing is moved at midnight. An unfinished Task keeps its date and shows as overdue; the next day's Plan proposes a
  new time.
- A Block points to its Task by an Obsidian block id (`^t-xxxxxx`) that the server appends to the Task line the first time
  it is needed, so the link survives a change of the Task's text.
- Appointments from outside (interview Steps, later Google Calendar) are read-only on the Planner: they are not Blocks.
