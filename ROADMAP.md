# Roadmap

Terms in capitals are defined in [GLOSSARY.md](GLOSSARY.md); the reasons behind the decisions are in [docs/adr/](docs/adr).

## Built

| Phase | What it delivered |
| --- | --- |
| 0. Home screen | A live page rebuilt from a still image and a short video: the Prism in Three.js and every panel around it ([record](docs/process)) |
| 1. Server and Vault | A local server that reads and writes the Vault. The Prism, note list, important notes, Projects and calendar show real Notes; outside edits reach the page through a file watcher |
| 2. Real chat | The Agent answers through the local Claude Code, reads and creates Notes, streams its reply, and the Prism lights the Layers it reads. One Conversation per day, saved in the Vault |
| 3. Interviews | Processes, editable Steps with dates, Outcomes, and a Dossier researched and written by the Agent |
| Travel | Preferences, flight Queries in Reference mode, Routes with a Cap, startable from the chat. An Opportunities screen was built in the same phase and later removed ([ADR 0011](docs/adr/0011-opportunities-screen-removed.md)) |
| 4. Routines | A scheduler in the server, Routines, the run log, Proposals, Notices in the menu, and a systemd unit to start at login |
| 5. Skills | Skills as files in the Vault, read by the Agent when a request matches, with every use recorded; a screen to edit them and to list Connections |
| Planner | Tasks read from checkbox lines in any Note, Blocks, weekly Goals, a Timer, a weather strip, the Agent's Plan of the day, and the Routines moved onto a sheet of this screen ([ADR 0009](docs/adr/0009-planning-lives-in-notes-in-the-obsidian-tasks-format.md)) |
| Chat panel | One chat module for Home, Travel and the Planner, which can grow wider, taller or to the whole screen while the other panels make room |
| One page | A router of about a hundred lines: the five screens became one page, opened screens stay alive, and one chat panel follows the screen on show ([how](docs/ARCHITECTURE.md#8-one-page-one-chat-panel)) |
| Google Calendar | The first Connection: the account's connector, read only, in use when a Skill lists it ([ADR 0012](docs/adr/0012-connections-are-account-connectors-read-only.md)) |
| Calendar on the Planner | A Routine copies the next 14 days of events into a note; the schedule shows them and the Plan works around them |
| Tests | 123 automated tests on a throwaway vault with a stand-in for the Claude Code CLI ([how](docs/ARCHITECTURE.md#9-tests)) |
| English rewrite | Code, API, documentation and Vault structure in English; the interface in English and Portuguese ([ADR 0007](docs/adr/0007-english-structure-two-ui-languages.md)) |

## Confirmed by testing

All of this was run for real against a test Vault during development.

- **Chat mode is confined to the Vault.** Asked to read `/etc/hostname` and to create a file outside the Vault, the Agent was denied both; inside the Vault it read and created Notes.
- **Unattended mode is confined to the Agent's folders.** In a Routine, editing one of the user's Notes and creating a Note at the Vault root were denied; writing under `Aether/` and to a Dossier worked.
- **The Agent remembers the Conversation.** A second message that said "based on that" used the previous answer.
- **The server sees what the Agent reads.** Every file the Agent reads or writes arrives in the stream, which is how Layers light up and how Skill uses are recorded.
- **The scheduler fires on its own and does not repeat.** A Routine whose time was moved into the past started within a minute, ran once, and showed "tomorrow" as its next run.
- **A Skill is used when it matches and only then.** "What should my three priorities be today?" made the Agent open the Agenda skill and follow it; "What time is it?" opened none. With a softer rule the Agent answered without opening the file; the rule had to say that reading the skill is the first action.
- **The generated Google Flights link opens the right search**, with origin, destination, dates and currency.
- **A Proposal can be accepted once.** Accepting appended the text to the end of the target Note; accepting again was refused.
- **A Task is changed in place.** Completing, dating and linking a Task to a Goal rewrote one line of its Note and left the rest untouched; a Block moved between days moved one line between two day notes.
- **The Plan is checked before it is written.** A real draft came back in 6 seconds with four items in free slots; accepting one made a Block, declining removed it, and the Task lines were untouched until then.
- **The chat follows the screen.** From the Planner, "add a task to buy milk and move the Run block to 18:30" added the line to the day note and changed the Block's time.
- **Upwork cannot be opened.** Told to fetch an upwork.com page and example.com, the Agent was denied the first by Claude Code ("WebFetch denied access to domain") and read the second.
- **The chat sizes.** Each screen was captured in the five sizes; with the chat wide, a scripted pointer over the moved Prism hit the same Layer as before, and a pointer over its old place hit nothing.
- **Moving between screens.** A scripted browser (`scripts/walk.py`) clicked through the menu while the stand-in agent was answering: one document load for the whole walk, the reply finished on another screen, back and forward worked, and the page raised no error.
- **Usage per job** was measured once each; the table is in the [README](README.md#what-was-measured).

## Not confirmed

- A person clicking through the screens in a browser. The pages were checked with headless screenshots and scripted clicks.
- Dragging Tasks and Blocks with a mouse, and the browser's location prompt for the weather (the calls behind them were tested).
- The morning Routine drafting the Plan at its scheduled time (the same function was run by hand).
- A Proposal created by the Agent (accepting and rejecting were tested with a hand-written one).
- The service starting after a reboot (it is enabled and active, but the machine was not restarted).
- Skills other than Agenda being triggered.
- How the measured usage relates to a subscription's limit: Anthropic does not publish the conversion.

## Connections, pending

No Connection is turned on. The user decides when to turn on each one; Aether is built to work without them and to gain
each one later without redoing a screen.

| Connection | What it adds | What it needs | Until then |
| --- | --- | --- | --- |
| Google Calendar | Appointments on the calendar, on the Planner (read only) and in the morning brief | Connecting it at claude.ai | The calendar shows only the dates of Notes and Steps |
| Gmail | Interview invitations; LinkedIn and Google Flights alert e-mails | Connecting it at claude.ai and turning on the alerts in each service | Processes are entered by hand; the user reads the alerts |
| SerpApi | Current flight prices, typical range, price history, a calendar for flexible dates, Routes watched automatically; hotel prices for the stay part of a Trip cost (Google Hotels, same key) | An API key; free up to 250 searches a month | Queries run in Reference mode; Routes wait for a price source; the stay is a web reference |
| Numbeo | Day-to-day prices by city for the Trip cost | A paid API key | Day-to-day spending is a web reference |
| Firecrawl | Reading pages the built-in fetch cannot open | An API key | Built-in search only |

**Upwork is deliberately not on this list** ([ADR 0010](docs/adr/0010-no-automated-access-to-upwork.md)). Its official MCP
server acts with the user's own account, has tools that submit proposals and send messages, and its terms are reported
to rule out continuous monitoring of postings; a daily Routine is exactly that. The Agent is also denied opening any
page of upwork.com. Postings there reach the user only as links found by a web search.

LinkedIn has no job-search API for individuals, so its path is reading alert e-mails. Skyscanner's MCP and Booking.com's
official MCP are for approved partners only and are out of reach ([ADR 0008](docs/adr/0008-trip-cost-in-parts-each-with-its-own-source.md)).

## Next

1. **Use it for a week** and fix what a real person in a real browser finds.
2. **SerpApi**, the simplest Connection: live prices, the "is this a good price?" verdict from typical range and history,
   and Routes that raise a Notice at the Cap or after a 10% drop since the last Notice.
3. **Gmail**, read only, once the risk of a planted request in an e-mail has a better answer than a rule in the prompt.
4. **Two more Routines**, once the usage of the first three is known: links between Notes (as Proposals) and a weekly
   review.
5. **A note reader** on the home screen, so a Layer can be opened without leaving Aether.
6. **Vector search**, when the Vault passes a few thousand Notes ([ADR 0005](docs/adr/0005-few-connections-no-vector-search.md)).

Out of scope for now: synthesized voice, Windows, syncing the Vault between machines, more than one user.
