# Roadmap

Terms in capitals are defined in [GLOSSARY.md](GLOSSARY.md); the reasons behind the decisions are in [docs/adr/](docs/adr).

## Built

| Phase | What it delivered |
| --- | --- |
| 0. Home screen | A live page rebuilt from a still image and a short video: the Prism in Three.js and every panel around it ([record](docs/process)) |
| 1. Server and Vault | A local server that reads and writes the Vault. The Prism, note list, important notes, Projects and calendar show real Notes; outside edits reach the page through a file watcher |
| 2. Real chat | The Agent answers through the local Claude Code, reads and creates Notes, streams its reply, and the Prism lights the Layers it reads. One Conversation per day, saved in the Vault |
| 3. Interviews | Processes, editable Steps with dates, Outcomes, and a Dossier researched and written by the Agent |
| Travel | Preferences, flight Queries in Reference mode, Routes with a Cap, startable from the chat. An Opportunities screen was built in the same phase and later removed ([ADR 0011](docs/adr/0011-opportunities-screen-removed.md)); Travel was removed later too ([ADR 0025](docs/adr/0025-travel-screen-removed.md)) |
| 4. Routines | A scheduler in the server, Routines, the run log, Proposals, Notices in the menu, and a systemd unit to start at login |
| 5. Skills | Skills as files in the Vault, read by the Agent when a request matches, with every use recorded; a screen to edit them and to list Connections |
| Planner | Tasks read from checkbox lines in any Note, Blocks, weekly Goals, a Timer, a weather strip, the Agent's Plan of the day, and the Routines moved onto a sheet of this screen ([ADR 0009](docs/adr/0009-planning-lives-in-notes-in-the-obsidian-tasks-format.md)) |
| Chat panel | One chat module for Home and the Planner (and Travel, while it existed), which can grow wider, taller or to the whole screen while the other panels make room |
| One page | A router of about a hundred lines: the five screens became one page, opened screens stay alive, and one chat panel follows the screen on show ([how](docs/ARCHITECTURE.md#8-one-page-one-chat-panel)) |
| Google Calendar | The first Connection: the account's connector, read only, in use when a Skill lists it ([ADR 0012](docs/adr/0012-connections-are-account-connectors-read-only.md)) |
| Calendar on the Planner | A Routine copies the next 14 days of events into a note; the schedule shows them and the Plan works around them |
| Tests | 260 automated tests on a throwaway vault with a stand-in for the Claude Code CLI ([how](docs/ARCHITECTURE.md#9-tests)); the type check and the tests run on every push |
| Careful writes | Every write replaces the file in one step and is refused when the note changed since it was read ([ADR 0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md)) |
| History | In a vault under Git, one commit per job of the Agent, apart from the user's own changes ([ADR 0014](docs/adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md)) |
| Search | A keyword index that ignores accents and capitals: a search row on the home screen, and the matching Notes handed to the Agent with each chat message ([ADR 0015](docs/adr/0015-a-keyword-index-derived-from-the-files.md)) |
| Usage on record | One line per run of the Agent in a note of the month, and a script that sums it up |
| Retries | A scheduled Routine that fails is tried again after 5 and 15 minutes before giving up for the day |
| Installer | `scripts/install.sh` writes the service and the launcher for this copy of the repository and can be run again |
| Openings | Watches, the job boards of three hiring services read by the server, the Fit judged by the Agent, a Routine every three days, and an Opening that becomes a Process ([ADR 0016](docs/adr/0016-openings-come-from-public-job-boards-read-by-the-server.md)) |
| Responses and the card dropdown | What a company answered, kept with its date on the Process; a dropdown on each card moves it to a Step or an Outcome |
| Board | The Interviews screen as a Board: Processes in columns from "Applied", dragged as they move on; Openings dragged in; the résumé dropped on the screen; the Dossier under the board, a column per section ([ADR 0018](docs/adr/0018-processes-on-a-board-and-a-resume-dropped-on-the-screen.md)) |
| Tags | A watched company is primary, secondary or neither; a Tag sets how often its companies are looked at, whether they are researched and what the research leaves out ([ADR 0019](docs/adr/0019-tags-say-how-a-watched-company-is-followed.md)) |
| Skills that guide a Routine | A Skill may name the Routine it guides: its instructions go into the job and the Skills screen shows the Routine beside it |
| Note reader | A click on a Note opens its text in the Notes panel, which grows wider, taller or over the whole screen; the Notes the Agent read or cited glow in the list as their Layers do in the Prism |
| English rewrite | Code, API, documentation and Vault structure in English; the interface in English and Portuguese ([ADR 0007](docs/adr/0007-english-structure-two-ui-languages.md)) |
| Path, Courses and Resources | A Course becomes a Track that follows its official guide, with the Weight of each Section; every Card names its Prerequisites, shown as the Path of the Track (Mermaid kept in the repository, the same diagram in the note); Resources for every Track and an article per Card ([ADR 0028](docs/adr/0028-the-path-is-drawn-by-a-vendored-copy-of-mermaid.md)) |

## Confirmed by testing

All of this was run for real against a test Vault during development.

- **The Agent on Windows.** With the server started by Bun on Windows 11 and Claude Code 2.1.332: a chat message was
  answered; asked to create a Note, the Agent was refused until the write rule named the Vault in POSIX form
  (`//c/Users/…` instead of `/C:\Users\…`), and then created it; with Google Calendar listed by a Skill, in a new
  conversation, it found the calendar tools and read the events. A conversation begun before the Connection was in use
  answered that it had no calendar.
- **Chat mode is confined to the Vault.** Asked to read `/etc/hostname` and to create a file outside the Vault, the Agent was denied both; inside the Vault it read and created Notes.
- **Unattended mode is confined to the Agent's folders.** In a Routine, editing one of the user's Notes and creating a Note at the Vault root were denied; writing under `Aether/` and to a Dossier worked.
- **The Agent remembers the Conversation.** A second message that said "based on that" used the previous answer.
- **The server sees what the Agent reads.** Every file the Agent reads or writes arrives in the stream, which is how Layers light up and how Skill uses are recorded.
- **The scheduler fires on its own and does not repeat.** A Routine whose time was moved into the past started within a minute, ran once, and showed "tomorrow" as its next run.
- **A Skill is used when it matches and only then.** "What should my three priorities be today?" made the Agent open the Agenda skill and follow it; "What time is it?" opened none. With a softer rule the Agent answered without opening the file; the rule had to say that reading the skill is the first action.
- **A Proposal can be accepted once.** Accepting appended the text to the end of the target Note; accepting again was refused.
- **A Task is changed in place.** Completing, dating and linking a Task to a Goal rewrote one line of its Note and left the rest untouched; a Block moved between days moved one line between two day notes.
- **The Plan is checked before it is written.** A real draft came back in 6 seconds with four items in free slots; accepting one made a Block, declining removed it, and the Task lines were untouched until then.
- **The chat follows the screen.** From the Planner, "add a task to buy milk and move the Run block to 18:30" added the line to the day note and changed the Block's time.
- **Upwork cannot be opened.** Told to fetch an upwork.com page and example.com, the Agent was denied the first by Claude Code ("WebFetch denied access to domain") and read the second.
- **The chat sizes.** Each screen was captured in the five sizes; with the chat wide, a scripted pointer over the moved Prism hit the same Layer as before, and a pointer over its old place hit nothing.
- **Moving between screens.** A scripted browser (`scripts/walk.py`) clicked through the menu while the stand-in agent was answering: one document load for the whole walk, the reply finished on another screen, back and forward worked, and the page raised no error.
- **Two job boards read for real.** The server read a board on Ashby and one on Greenhouse: the postings came back and were written as cards. Finding a board from a company's name alone was tried on eight companies: six were found, one is on a board whose name is not the company's, and one publishes its openings on a service Aether does not read.
- **Usage per job** was measured once each; the table is in the [README](README.md#what-was-measured).

## Not confirmed

- **Covers and Lesson diagrams with the real agent.** Built with the stand-in and one drawing written by hand to see the
  card: whether the agent, without the `anatomy` kit, writes a figure that reads as an object, how long a Cover takes
  and what it uses, and whether Lessons get better diagrams from `diagram-design`, is not checked.
- **Courses, the Path and Resources with the real agent.** Built and looked at with the stand-in only: whether the
  agent finds the official guide of a real course (or the course by its name when the page asks for a login), keeps to
  the Weights the guide states, gives Prerequisites that make sense, and returns addresses that open, is not checked;
  how long a course breakdown takes and what it uses is not measured.
- **A long Path.** Drawn with 11 Cards in 4 Sections; a course of 50 Cards, and how Mermaid lays it out, was not looked at.

- **Recall with the real agent.** The prompts that write, check and judge Questions, the `--tools ""` mode of the judge, and the judge running beside another job were run with the stand-in agent only; whether Opus and Sonnet return the JSON asked for, how long a batch and a judgement take and what they use is not measured.
- **A Variant written by the real agent.** Run with the stand-in only: whether it really asks from another angle, and not a rewording, is not checked.
- **A Correction written by the real agent.** The queue, the scoped write and the page were run with the stand-in agent and a page put in place by hand; whether the agent follows the lesson skill from the user's own answer, and how long and how much one takes, is not measured.
- **Speaking an answer with a real microphone.** The recording was made by headless Chrome from a synthetic Portuguese voice and transcribed by the real model, word for word; a person speaking into a real microphone, in a noisy room or in English with an accent, was not tried.
- **How fair the Score is.** Whether the judge gives credit for a right answer in other words, and in Portuguese, the way the rubric means it, was not checked on real answers.
- A whole video made with the real Agent. The turns and the order of the programs were tested with stand-ins; the skill's real programs (narration, review, render) were run on the skill's own example on Linux; a film was played in the Card's window in a headless browser.
- The "Project idea" section written by the real Agent: the request was tested, a Dossier with it was not built.
- Dragging a Card to another Track with a real mouse: the drop was fired by a script in a headless browser; storing, bringing back and the sheet were clicked.
- A posting link read by the real Agent, and one looked up on a real Greenhouse, Ashby or Lever board from the screen: the first was tried with the stand-in, the second is covered by a test with a stand-in board.
- The breakdown of a job switched on in Learn, done by the real Agent (with and without a posting link): the request and the keeping of its answer were tested with the stand-in.
- The light theme and the larger text sizes on every state of every screen: the six screens were looked at in a headless browser, in both themes, at the default and the largest size, in English and partly in Portuguese; overlays (forms, the reader, the price overview, a Lesson) and screens full of real data were not.
- The contrast of the light theme measured with a tool: the colours were chosen and checked by eye on screenshots.
- Research on a company written by the real Agent: the request and the keeping of its answer were tested with the stand-in.
- The "research" Routine running by itself over several days, at the pace a Tag sets.
- The typical salary on a card taken from a Dossier written by the real Agent: the line it must start the section with is in the prompt, and reading it was tested on a hand-written Dossier. The pay published by postings was read for real on two boards.
- Dragging a card, an Opening or a file with a real mouse: the drags were scripted in a headless browser, and the résumé went in through the file picker.
- A real résumé in PDF through the screen (the tests use a small PDF made for them).
- The real Agent replying in English to a message in Portuguese and ending with the message in English: the rule is in its prompt and the saving was tested with the stand-in.
- The Fit judged by the real Agent: the prompt and the check of its answer were tested with the stand-in, and no real run was made.
- The `openings` Routine at its real time, three days apart (the tests set the last run back and call the scheduler's tick).
- A board on Lever: the format follows its documentation and was not read for real.
- The two new sections of the Dossier written by the real Agent.
- The Openings tab, the card dropdown, the Responses and the note reader with a mouse: they were checked with a headless capture and scripted clicks.
- **Learn with the real Agent.** The screen was built and looked at with the stand-in: the breakdown returned prepared
  data and the Lesson was a file placed by hand. Not run: a real posting read and broken down, a Lesson written by the
  `lesson` skill, how long and how much plan usage a Lesson takes, and whether the scoped write rule is honoured by the
  CLI (it was checked on the arguments only). Postings that ask for a login will not open; pasting the text is the way.
- **The rest of Aether on Windows.** Chat, a write and the calendar were run there for real (see "Confirmed by
  testing"). Not run there: a Routine on its schedule, the unattended mode, a Dossier, a travel Query, a Lesson, a video
  (the skill's programs are bash scripts), and the history of a Vault that is a Git repository. The installer is for Linux (systemd), so nothing starts the server
  at login. Five tests fail on Windows for reasons of that kind: the installer (two), file permissions, a path
  expected to start with `/`, and the text of a PDF résumé.

- The history in a real Vault: the commits were checked in the automated tests, on throwaway repositories.
- A Routine tried again at its real time, 5 and 15 minutes later (the tests call the scheduler's tick directly).
- Whether the Notes handed to the Agent with a chat message make its answers better or only longer: no real run was made.
- The search row with a keyboard and a mouse; it was checked with a headless capture and scripted typing.
- `scripts/install.sh` starting the service: it was run with `--no-start`, into an empty home folder.

- A person clicking through the screens in a browser. The pages were checked with headless screenshots and scripted clicks.
- Dragging Tasks and Blocks with a mouse, and the browser's location prompt for the weather (the calls behind them were tested).
- The morning Routine drafting the Plan at its scheduled time (the same function was run by hand).
- A Proposal created by the Agent (accepting and rejecting were tested with a hand-written one).
- The service starting after a reboot (it is enabled and active, but the machine was not restarted).
- Skills other than Agenda being triggered.
- How the measured usage relates to a subscription's limit: Anthropic does not publish the conversion.

## Connections, pending

One Connection is wired in: Google Calendar, read only. The user decides when to turn on each of the others; Aether is
built to work without them and to gain each one later without redoing a screen.

| Connection | What it adds | What it needs | Until then |
| --- | --- | --- | --- |
| Gmail | Interview invitations; LinkedIn alert e-mails | Connecting it at claude.ai and turning on the alerts in each service | Processes are entered by hand; the user reads the alerts |
| Firecrawl | Reading pages the built-in fetch cannot open | An API key | Built-in search only |

**Upwork is deliberately not on this list** ([ADR 0010](docs/adr/0010-no-automated-access-to-upwork.md)). Its official MCP
server acts with the user's own account, has tools that submit proposals and send messages, and its terms are reported
to rule out continuous monitoring of postings; a daily Routine is exactly that. The Agent is also denied opening any
page of upwork.com. Postings there reach the user only as links found by a web search.

LinkedIn has no job-search API for individuals, so its path is reading alert e-mails. The same goes for sites of
interview reports and salaries: there is no official way for one person to read them, so what is public there reaches
a Dossier through a web search, as a link ([ADR 0016](docs/adr/0016-openings-come-from-public-job-boards-read-by-the-server.md)).

## Next

1. **Use it for a week** and fix what a real person in a real browser finds.
2. **Gmail**, read only, once the risk of a planted request in an e-mail has a better answer than a rule in the prompt.
3. **An interview remark in Recall**: before an interview, a word from the judge on how the answer would sound said out
   loud (clear, short, in order), apart from the Score of its content.
4. **Two more Routines**, once a month of the usage note shows what the first three use: links between Notes (as
   Proposals) and a weekly review.
5. **The date of an exam in Recall**: a Course Track with an exam date puts its Questions first as the day comes, as
   an interview does today.
6. **An undo button** for the last job, on top of the history: today it is `git revert` in the Vault.
7. **More hiring services** for the Watches (Workable, Personio, a company's own careers page), as the companies a user
   names call for them.
8. **Search by meaning**, when searches start missing Notes that say the same thing in other words
   ([ADR 0015](docs/adr/0015-a-keyword-index-derived-from-the-files.md)).

Out of scope for now: synthesized voice, Windows, syncing the Vault between machines, more than one user.
