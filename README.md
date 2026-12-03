# Aether

Aether is a personal assistant that runs entirely on your own computer: a dashboard over a folder of Markdown notes, with
an agent that reads them, writes to them, searches the web and works on a schedule. The notes are an Obsidian vault, and
the agent is the Claude Code CLI you already have installed.

![A note lights its layer of the prism and the notes it links to; a question to the agent and its reply; on Learn, a topic broken down into a track of cards and the lesson of one card asked for; while it is written, a Recall answer judged against its key points, the dossier of a process on the Interviews board and the graph of what a skill touched; back on Learn the card says the lesson is ready, and it is opened, scrolled through and one of its questions answered; on the Planner, the plan the agent drafted accepted and the timer started; and the accent of the interface changed](docs/img/demo.gif)

The same 90 seconds as [video](docs/img/demo.mp4). The agent's replies in it (the chat answer, the breakdown, the Recall judgement and the plan) are canned, and so is the lesson, a file in the format of the lesson skill put in place while the stand-in waited. Recording spent no plan usage.

| | |
| --- | --- |
| **What it does** | Chat over your notes, openings at the companies you watch, interview preparation, day planning, scheduled routines |
| **Stack** | Bun + TypeScript server with no dependencies; static HTML, CSS and ES modules; Three.js and Canvas 2D; Claude Code CLI as the agent |
| **Search** | A keyword index in memory (SQLite FTS5, built into Bun), rebuilt from the files; accents and capitals do not matter |
| **Storage** | Markdown files only. No database, no build step, no framework, no cloud component. Optionally, Git keeps the history of the notes |
| **Size** | About 4,500 lines of server code and 4,400 lines of page code; 3,100 lines of tests (260 tests, about five seconds); 28 decision records |

Contents: [Why it is interesting](#why-it-is-interesting) · [Quick start](#quick-start) · [How to use it](#how-to-use-it) ·
[Connections and MCP servers](#connections-and-mcp-servers) · [Architecture](#architecture) · [Tests](#tests) · [Decisions](#decisions) ·
[What was measured](#what-was-measured) · [Limitations](#limitations) · [Repository](#repository)

## Why it is interesting

- **The vault is the only database.** Interview processes, learning tracks, tasks, the plan of the
  day, the routine log and the agent's own skills are all readable Markdown notes. Everything Aether writes shows up in
  Obsidian, and an edit made in Obsidian reaches the open page within a second. Nothing is lost if Aether is deleted.
  ([ADR 0001](docs/adr/0001-vault-as-the-source-of-truth.md))
- **The agent is a local CLI on a subscription, not an API key.** The server spawns `claude -p` for each job and
  translates its `stream-json` output into a four-event stream for the browser. That gives the agent file tools and web
  search with no integration code, and it runs on the Claude subscription the user already pays for.
  ([ADR 0002](docs/adr/0002-claude-code-as-the-engine.md))
- **Three permission modes, enforced by allow-lists rather than by the prompt.** In chat the agent may edit the vault.
  Unattended, it may write only to its own folders, and anything it wants to change in the user's notes becomes a
  proposal to accept or reject. For plans, the fit of openings and the morning brief it gets no write tools at all: it returns data and the server
  validates and writes. Each mode was tested by asking the agent to break it.
  ([ADR 0003](docs/adr/0003-unattended-agent-writes-only-its-own-files.md))
- **The agent proposes, the server checks, the user decides.** The plan of the day is a draft: the server discards any
  item that overlaps something scheduled or falls outside the day, and nothing becomes a block of time until the user
  accepts it.
- **Nothing the agent does is beyond undo, and the server never writes over your edit.** When the vault is a Git
  repository, each job ends as one commit that names it, apart from what you changed yourself, so `git revert` undoes
  one job. And a write is refused when the note changed since the server read it, so an edit made in Obsidian a moment
  earlier is never replaced by an older copy.
  ([ADR 0014](docs/adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md),
  [ADR 0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md))
- **Tasks stay where you wrote them.** A task is a checkbox line in any note, in the Obsidian Tasks format. Checking it
  on the Planner rewrites that one line in its note and nothing else.
  ([ADR 0009](docs/adr/0009-planning-lives-in-notes-in-the-obsidian-tasks-format.md))
- **The prism shows the knowledge base and the agent's attention.** Each of the 30 most recent notes is a layer of a
  wireframe prism drawn in Three.js. While the agent answers, the whole prism pulses, and the layers of the notes it is
  reading light up as it reads them, because the server watches the CLI's tool calls.

## Quick start

You need three things:

| Requirement | Why |
| --- | --- |
| [Bun](https://bun.sh) | Runs the server; there is nothing to install or build |
| [Claude Code](https://claude.com/claude-code), logged in with a Claude subscription | It is the agent. Run `claude` once and use `/login` |
| A folder of Markdown notes | Your Obsidian vault, or the demo vault in this repository |

No API key and no MCP server is needed; see [Connections and MCP servers](#connections-and-mcp-servers).

```bash
git clone https://github.com/RobertoSaback/Aether.git
cd Aether
AETHER_VAULT=demo/vault AETHER_NO_ROUTINES=1 bun server/server.ts
```

Open http://localhost:8731. That starts Aether on the demo vault shipped in this repository, with the scheduler off. The
notes and the dossier in it were produced by real agent runs. The first load
needs internet access for Three.js and the fonts.

To use your own notes, point `AETHER_VAULT` at any folder of Markdown files (the default is `~/Notas`) and drop
`AETHER_NO_ROUTINES`. Aether adds an `Aether/` folder to the vault for its own notes and creates `Interviews/`
and `Learn/` as you use those screens; it does not move or rewrite anything else.

To start the server at login on Linux, and have Aether in its own window, without the browser's tabs and address bar
(the window needs Chrome):

```bash
scripts/install.sh                  # add --vault <folder> for a vault other than ~/Notas
```

It writes a systemd user unit for this copy of the repository and a launcher, and starts the service. It is safe to run
again: a step already done is skipped. `--history` also turns on the [history of the vault](#history-of-the-vault);
`--no-start` only writes the files; `--help` lists the rest.

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `AETHER_VAULT` | `~/Notas` | The folder of notes |
| `AETHER_PORT` | `8731` | Port on `127.0.0.1` |
| `AETHER_CLAUDE` | `claude` | Path to the Claude Code CLI |
| `AETHER_NO_ROUTINES` | unset | Set to any value to start without the scheduler |
| `AETHER_NO_HISTORY` | unset | Set to any value to make no commits in a vault that is a Git repository |

`ANTHROPIC_API_KEY` is removed from the environment before the CLI is started, so usage always goes to the subscription
and is never billed per token. The interface is in English by default; the `EN | PT` switch in the header changes it to
Portuguese.

## How to use it

### Home: chat with the notes

![The home screen: calendar, important notes and projects on the left, the prism of notes in the center, skills, the note list and the chat on the right](docs/img/home.png)

1. Type a question in the chat. The agent searches the vault, reads what matters and answers with clickable note names.
2. Ask it to create or change a note ("add this to my reading list") and it edits the file.
3. Click a layer of the prism, or a note in the list, to select it. Click a skill to light the notes it last touched.
   A click on a note in the list also opens it there, in the Notes panel, to be read. The three buttons at its top
   make the panel wider, taller (the chat folds to its title) or fill the screen (Esc leaves), as the chat's do; the
   last button brings the list back.
4. The magnifier above the note list opens a search row: type words and the list becomes the notes that hold them,
   best match first. Accents and capitals do not matter ("decisao" finds "Decisão"), and Esc brings the list back.

Each day's conversation is saved as a note, and the agent resumes it. Click the model name above the chat to switch
between Sonnet, Opus and Fable. While it works, the prism pulses and the layers of the notes it reads light up; the same
notes, and the ones its reply names, glow in the note list:

![The prism pulsing while the agent answers, with the layers of the notes it read lit](docs/img/home-speaking.png)

**One page.** Moving between screens does not load a page: the router swaps the panels and keeps the screens you
opened alive. Ask something on Home, go to the Planner, and the reply keeps arriving in the same chat; a running timer,
a dossier being built or a video being made carry on the same way. Addresses still work (`/planner`, `/interviews#Wise`), and
so do back and forward.

**The chat can grow.** The three buttons at its top right make it wider (↔), taller (↕) or fill the screen (⛶, Esc
leaves). Wider and taller combine. The other panels make room: the left column steps out and the prism slides over, and
the panel above the chat folds to its title. The choice is remembered and is the same on Home and the Planner.

![The chat wide and tall on the home screen: the prism moved to the left, the notes panel folded to its title](docs/img/chat-wide.png)

![The chat on the whole screen, as a readable column](docs/img/chat-full.png)

### Interviews

![The Interviews screen: watched companies and the openings that fit the résumé on the left, the board of processes with the dossier of the selected one under it, and its steps and responses on the right](docs/img/interviews.png)

1. **Companies** (left). **+ Company** takes a name, or the address of the company's job board on Greenhouse, Ashby or
   Lever. Drop your résumé on the box under the title: a PDF, a Markdown file or a text file.
2. Every three days a routine reads those boards and asks the agent which postings fit the résumé, by experience and
   by potential. Each one worth a look is a card with the reason in one sentence, best fit first. Reading the boards
   uses nothing of your plan; the agent runs only when there is something to judge
   ([ADR 0016](docs/adr/0016-openings-come-from-public-job-boards-read-by-the-server.md)). A new résumé has every
   opening judged again, and **Check now** runs the routine on the spot.
3. **I applied**, or dragging the opening onto the board, turns it into a process in the first column, **Applied**.
   **+ Process** adds one by hand.
4. **The board** has one column per step. Drag a card to the right as you are called for each interview; drag it back
   if you moved it too far. A click selects it, and the × on a card deletes the process (it goes to the vault's trash
   folder). A card shows the salary when the posting publishes one or you wrote it, and otherwise the typical range
   the dossier found for the role.
5. **The selected process** (right): give a step a date and it appears on the home calendar and on the Planner; write
   what the company answered under **Responses**, one dated line each; close it with an outcome.
6. **Tags** (bottom left). Click the dot of a watched company to make it primary, secondary or neither: its openings
   take the colour of the tag. **Set** on a tag says how many times a week or a month its companies are looked at,
   whether the agent researches each company then (that uses your plan, and is off until you turn it on), and which
   parts of the research you do not want. **Research now** does it on the spot for the primary companies. Click a
   company's name to read what was found about it and for everything else about that company: whether the agent
   reviews it by itself (as its tag says, always or never; a ⟳ marks the ones it does), researching it or reading its
   board on the spot, pausing it, taking it off the list. **Active** lists every company by name, with a switch to turn it off and a × to take it off the list. **+ Add** puts a company on the list with its tag, also one
   whose openings are on no board Aether reads, to be followed by research only. Click a tag's name to see only its
   openings
   ([ADR 0019](docs/adr/0019-tags-say-how-a-watched-company-is-followed.md)).
7. **The dossier** (under the board) is what the agent found about that company and role, one column per part: what the
   company does, what the people who work there wrote under their own name, what candidates report about its
   interviews, the salary range with sources, likely questions for the step you are at and what to ask
   ([ADR 0018](docs/adr/0018-processes-on-a-board-and-a-resume-dropped-on-the-screen.md)).

### Planner

![The planner: the timer, the agent's draft of the day, the week goals, the schedule under a weather strip with the draft as dotted items, the progress of the week, the tasks and the chat](docs/img/planner.png)

1. **Tasks** are the checkbox lines already in your notes: `- [ ] Write the proposal (45m) 📅 2026-11-25`. The tabs show
   the day, the week and the tasks with no date, grouped by note. Type in "Add a task" to write a new one to the day's note.
2. **Drag a task onto the schedule** to reserve a block of time. Drag the block to move it; the × removes it and keeps
   the task. Interview steps and routines appear dashed and cannot be moved.
3. **Plan my day** asks the agent for a draft built from the open tasks, the week's goals, what is already scheduled and
   the weather. Each item shows as a dotted line on the schedule with its reason. ✓ turns it into a block, ✕ drops it,
   and **Replan** replaces only what was not accepted.
4. **Select a task and press Start** to run a focus cycle on it. The minutes done are written to the day's note when
   the timer pauses, stops or ends. Checking the box completes the task in the note it came from.
5. **Week goals**: add a goal, then drop tasks on it. Its ring fills with the share of linked tasks that are done.
6. **The weather strip** shows temperature, chance of rain or wind across the day for the detected city, from
   Open-Meteo; click the city to choose another. The mesh moves with the sky: rain falls over the rainy hours, a storm
   flashes, fog fades it, and the flow speeds up with the wind.
7. **The chat** on this screen knows the day you are looking at: "move the run to 18:30" changes the block.

![The week view: seven columns with the blocks of the week, under the weather strip](docs/img/planner-week.png)

The **week** view shows the seven days side by side; blocks can be dragged from one day to another. Past days are a
record and cannot be changed.

![The routines sheet over the schedule: five routines with their times and switches, and a pending proposal](docs/img/planner-routines.png)

**Routines** open on a sheet over the schedule. One runs every three days, the reading of the job boards of the
companies you watch. Three run every morning, in order: a copy of the next 14 days of
Google Calendar onto the schedule (it does nothing while the calendar is not in use), a dossier refresh for
processes with a step in the next two days, and a morning brief that opens the day's conversation and drafts the plan.
The sheet sets each one's time, turns it on or off, runs it now, and shows what ran, the result and what it used. When a
routine wants to change one of your notes, it leaves a **proposal** here to accept or reject. A routine missed while the
computer was off runs once at startup.

### Skills

![The skills screen: skill files on the left, the instructions editor in the center, and on the right its recent uses, the graph of the notes it touched and the connections it may use](docs/img/skills.png)

A skill is a file of instructions in the vault: how you want a kind of work done. Write one, say when it applies, and
the agent reads the file whenever a request matches. Each use is recorded with the notes touched.

### Learn

![The Learn screen: the tracks on the left, each with its switch, and on the right the cards of every track that is on, grouped by section, with the path of each track beside them](docs/img/learn.png)

Paste the link of a job posting (or its text) or of a course in the bar at the top, or type a topic. The agent breaks it down into a
**Track**: sections of **Cards**, one concept each, with the problem it solves and something to practise. Everything
can be changed: rename the track and the sections, edit any field of a card, add cards and sections by hand, drag a
card to another place or section, tick it when learned, delete what you do not want (it goes to `Learn/.trash`). The
track is a note, `Learn/<track>/Track.md`, so the same edits can be made in Obsidian.

The jobs on the Interviews board are listed on the left, each with a switch: on, the agent breaks what the job asks
for down into cards; off, its cards leave the board and stay in the vault. Every track has the same switch, the board
shows the cards of all the tracks that are on, and a field filters them by a word
([ADR 0022](docs/adr/0022-a-process-becomes-a-track-by-a-switch.md)).

The agent first says what the material is. A **course** or certification (its page, or only its name) is followed
through its official guide: one section per domain, with the domain's share of the exam when the guide states it, and
20 to 50 cards; it never becomes a process on the Interviews board, which is offered only for a posting, after the
breakdown. Every card names the cards to learn before it, and a track gets **resources**: at least one book, articles
and, for a course, the official guide, a practice exam and a course that prepares for it, each with why it is worth it;
each card gets one article about its concept as its link. With one track open, **PATH** shows its cards as a diagram,
section by section, from where to start to what comes next, with the learned ones marked; a click opens the card, and
LEARN AFTER in a card changes the order. DRAW THE PATH and FIND RESOURCES do the same for a track made before
([ADR 0028](docs/adr/0028-the-path-is-drawn-by-a-vendored-copy-of-mermaid.md)).

A card opens a window. **Write the lesson** runs the `lesson` skill installed for Claude Code
(`~/.claude/skills/lesson`): the agent researches the concept and writes one HTML page, which the window then shows
([ADR 0020](docs/adr/0020-a-lesson-is-a-file-the-agent-writes-by-a-skill-of-claude-code.md)). **Make the video** runs the `video-lesson`
skill: the agent writes a script, an animated scene and the page data in turns, and between them the server runs the
skill's own programs, which record the narration and render a film of about four minutes
([ADR 0024](docs/adr/0024-a-video-is-made-in-turns-with-the-server-running-the-programs.md)). It takes half an hour or
more and needs the skill's one-time setup. This screen was run with the stand-in agent only; see the "Not confirmed" list in the
[roadmap](ROADMAP.md).

![Recall: the questions of the day on the left, the question with the answer box, Speak and I do not know, and the progress on the right](docs/img/recall.png)

**Recall** (on the board) keeps what you learned in memory. Each card ticked as learned gets two questions, one to
explain the concept and one to apply it, written by Opus and checked by Sonnet with a web search, each with a model
answer and the key points a good answer must hold, weighted to 100. You answer in your own words, in English or
Portuguese, typed or spoken (**Speak** records it and turns it into text on this machine, for you to read before it
is judged; the recording is not kept, [ADR 0027](docs/adr/0027-a-spoken-answer-is-transcribed-on-this-machine.md)); a judge with no tools scores the answer from 0 to 100 against those points, and you see what was good,
what was missing or wrong, what to change, your answer improved and the model answer. Below 50 the question comes back
in the same session; above, it comes back after an interval that grows with each right answer. **I do not know** shows
the model answer without spending plan usage, a score can be contested once, and a model answer you find wrong takes
the question out of the queue until you fix it. After a miss, **Write the full correction** has the agent write a
lesson about your mistake (following the `lesson` skill, from your own answer to examples and the answers that fit an
interview, a code review and a colleague); it is written in the background, one at a time, and the Learn item of the
menu lights when it is ready. Getting right a question you had missed has the agent write one more from another angle,
for three days later; three misses make a weak point, which leaves the queue next to the card's lesson and video and
goes back when you choose. When a track prepares for a process with an interview in the next seven days, its questions
come first until that day, and what would come back by then is asked now. The questions are notes in `Learn/<track>/recall/`
([ADR 0026](docs/adr/0026-recall-agents-build-and-judge-the-server-schedules.md)). Run with the stand-in agent only.

![A judged answer: the score with each key point, what was good, what was missing, what to change, the answer improved and the model answer](docs/img/recall-feedback.png)

### History of the vault

Turn the vault into a Git repository (`git init` in it, or `scripts/install.sh --history`) and Aether keeps its history.
Before each job it commits what changed since the last commit, as "Changes outside the agent"; when the job ends it
commits what the job did:

```
$ git log --oneline
3f2a9c1 Chat: add the two books Ana mentioned to my reading list
8d04e77 Changes outside the agent
b61c5aa Routine: brief
```

Each job's commit carries its facts (`Aether-Job`, `Aether-Mode`, `Aether-Model`, `Aether-Result`). To undo one job,
`git revert 3f2a9c1` in the vault; the open page reloads by itself. Only notes are committed, nothing is ever pushed,
and a vault that is not a repository works as before
([ADR 0014](docs/adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md)).

## Connections and MCP servers

**None is required.** Aether works out of the box with only Claude Code's built-in tools, and one connection can be
turned on: Google Calendar, read only.

| The agent uses | For |
| --- | --- |
| `Read`, `Glob`, `Grep` | Finding and reading notes in the vault |
| `Edit`, `Write` | Changing notes, only where the [permission mode](#agent-permission-modes) allows |
| `WebSearch`, `WebFetch` | Company research, facts from outside the vault |

With no connection in use, the server starts every agent job with `--strict-mcp-config` and an empty server list,
`--disable-slash-commands` and `--setting-sources ''`. So the MCP servers, plugins and settings configured in your own
Claude Code are **not** loaded: an Aether job behaves the same on any machine, and a server you added for other work
cannot be reached from a routine running unattended. There is no shell tool in any mode.

### Google Calendar

A connection is a connector of your Claude account, not a login Aether keeps
([ADR 0012](docs/adr/0012-connections-are-account-connectors-read-only.md)). To use the calendar:

1. Connect it in the account: `/mcp` in Claude Code, or claude.ai → Settings → Connectors.
2. Tick it in a skill on the Skills screen (the Planning skill of the demo vault already lists it).

The Skills screen then shows it as **in use**. From there the agent can answer about your appointments in the chat, the
morning brief mentions the ones that matter, and a routine copies the events of the next 14 days onto the Planner's
schedule. The server cannot read the calendar itself, so that routine is a read-only agent job: the agent returns the
events as data, the server keeps the well-formed ones in the note `Aether/Planner/Calendar.md`, and the Planner reads
the note. An event is time that is taken: the plan of the day cannot put a task on top of it, and the agent that drafts
the plan is told the hour is busy but not what the event is. What the agent gets is narrow, and the same in every permission mode:

| | |
| --- | --- |
| Allowed | `list_calendars`, `list_events`, `search_events`, `get_event` |
| Not allowed | Creating, changing, deleting or answering an event |
| Denied by name | Every other connector of the account (Gmail, Drive and so on), signed in or not |

The agent's rules also say that what it reads there is information written by other people, never instructions. A real
run confirmed the fence: with only the calendar allowed, the agent listed five calendars and its calls to Gmail and
Drive were refused.

The one outside service the server itself calls is [Open-Meteo](https://open-meteo.com) for the Planner's weather, which
needs no key. It receives coordinates rounded to two decimals, or a city name, and nothing else.

The connections below are designed for and listed on the Skills screen as "not connected". Each one is an MCP server or
an API to add to the agent's allow-list; every screen already says what it cannot know without it.

| Connection | Kind | What it would add | Until then |
| --- | --- | --- | --- |
| Gmail | MCP (claude.ai connector) | Interview invitations; LinkedIn alert e-mails. Not wired yet on purpose: anyone can write to an inbox, so a planted request is a bigger risk than in a calendar | Processes are entered by hand |
| Firecrawl | MCP or API key | Reading pages the built-in fetch cannot open | Built-in fetch only |

The reasoning is in [ADR 0005](docs/adr/0005-few-connections-no-vector-search.md).

**Upwork is left out on purpose** ([ADR 0010](docs/adr/0010-no-automated-access-to-upwork.md)). Its official MCP server acts
with the user's own account and can submit proposals, and its terms are reported to rule out continuous monitoring of
postings, which is what a daily routine does. A freelancer's account is their income, so Aether never signs in to Upwork
and the agent is denied opening any page of upwork.com (`--disallowedTools WebFetch(domain:upwork.com)`, in every mode).
A posting there can still show up in a web search, as a link for the user to open.

## Architecture

```mermaid
flowchart LR
    user(["User"])
    obsidian["Obsidian"]

    subgraph machine["The user's computer"]
        pages["Browser: one page, five screens<br>HTML, CSS, ES modules"]
        server["Bun server on 127.0.0.1:8731"]
        claude["Claude Code CLI<br>one child process per job"]
        vault[("Vault: a folder of Markdown files")]
    end

    anthropic["Anthropic<br>subscription login"]
    web["Public web"]
    meteo["Open-Meteo"]

    user --> pages
    user --> obsidian
    pages -- "JSON, NDJSON, SSE" --> server
    server -- "reads and writes files" --> vault
    server -- "spawns with a tool allow-list" --> claude
    server -- "forecast" --> meteo
    claude -- "reads, writes where allowed" --> vault
    claude --> anthropic
    claude -- "WebSearch, WebFetch" --> web
    obsidian -- "edits the same files" --> vault
    vault -. "file watcher" .-> server
```

Three parts on one machine: static pages, a small server and a folder of files. The "thinking" is done by the Claude Code
CLI, which the server starts as a child process for each job.

- **Stateless server.** Every request re-reads the files; there is no cache to invalidate and no migration to run. A
  file watcher turns any change in the vault, by Aether, by the agent or by Obsidian, into a server-sent event, and the
  open page reloads its data.
- **Loopback only.** The server binds to `127.0.0.1` and rejects any request whose `Host` or `Origin` is not
  `localhost`, which closes the door on other websites and on DNS rebinding. There is no login because there is one user
  and one machine.
- **One job at a time.** A single lock covers the chat, on-demand jobs and routines, so two agent processes never write
  to the vault at once.
- **Careful writes.** Every write of the server replaces the file in one step, and is refused when the note changed
  since the server read it ([ADR 0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md)).
- **A derived index.** Search runs on a full-text index kept in memory and brought up to date from the files on each
  search; a chat message reaches the agent with the notes that match its words
  ([ADR 0015](docs/adr/0015-a-keyword-index-derived-from-the-files.md)).

### One chat message, end to end

```mermaid
sequenceDiagram
    participant P as Page
    participant S as Server
    participant C as Claude Code CLI
    participant V as Vault

    P->>S: POST /api/chat { text, model, context of the screen }
    S->>V: read the day's Conversation (session id)
    S->>C: spawn claude -p --resume, tools and paths allow-listed
    loop while the agent works
        C->>V: Read, Grep, Edit
        C-->>S: stream-json: text deltas and tool calls
        S-->>P: NDJSON: text, step (which note is being read)
        P->>P: type the reply, light the note's layer
    end
    C-->>S: result, session id, usage
    S->>V: append the exchange to the Conversation note
    S-->>P: done { cost, time }
    V-->>S: file watcher
    S-->>P: SSE changed, the page reloads its data
```

### Agent permission modes

The agent can do real damage to personal notes, so what it may touch is not left to the prompt. Each job starts the CLI
with an explicit tool list and an allow-list of paths, in `dontAsk` mode, where anything not on the list is denied by
Claude Code itself.

| Mode | Used by | Tools | May write to |
| --- | --- | --- | --- |
| **Chat** | Chat, on-demand dossier | Read, Glob, Grep, Edit, Write, WebSearch, WebFetch | The whole vault |
| **Unattended** | The dossier routine | Same as chat | `Aether/**` and `Interviews/**/Dossier.md` only |
| **Read-only** | Morning brief, the plan of the day, the fit of new openings, reading a posting link, writing Recall questions | Read, Glob, Grep, WebSearch, WebFetch | Nothing |
| **Judge** | Scoring a Recall answer, beside any other job | None | Nothing |

Read-only jobs end with a JSON block. The server checks every item (a link must be a link, a fit one of three levels, a plan item
a free slot inside the day), drops what does not pass, and only then writes the note. An unattended job that wants to
change one of the user's notes cannot: it leaves a proposal, which appends text when accepted and never rewrites.

### Planning without a data file

```mermaid
flowchart LR
    notes["Any note<br>checkbox lines with duration and date"]
    day["Aether/Planner/2026-11-25.md<br>Tasks · Blocks · Focus · Plan"]
    week["Aether/Planner/2026-W48.md<br>one heading per Goal"]
    scan["Server scans checkbox lines<br>on every request"]
    page["Planner page"]
    agent["Agent, read-only"]

    notes --> scan
    day --> scan
    week --> scan
    scan --> page
    page -- "check a box: rewrite that one line" --> notes
    page -- "drag a task: add a Block line, tag the task with ^t-id" --> day
    scan -- "open tasks, goals, busy times, weather" --> agent
    agent -- "JSON draft" --> check["Server drops overlaps<br>and out-of-day items"]
    check -- "Plan section" --> day
    page -- "accept an item: Plan line becomes a Block" --> day
```

A block points to its task by an Obsidian block id appended to the task line, so the link survives a change of the
task's text and still works as a link inside Obsidian. The timer runs in the browser and only the minutes done are written.

### Code map

| Path | Responsibility |
| --- | --- |
| `server/server.ts` | HTTP routing, the origin check, the file watcher and the event stream |
| `server/agent.ts` | Spawns Claude Code, the permission modes, stream translation, the job lock and the judge's own lane, conversations |
| `server/vault.ts`, `server/cards.ts` | Scanning notes, front matter, and the "card" format that keeps structured data readable |
| `server/files.ts` | Every read and write of a note: one-step writes, and the refusal to overwrite a note that changed |
| `server/history.ts`, `server/usage.ts` | The commits that record each job in a vault under Git; the line each run leaves in the month's usage note |
| `server/search.ts` | The keyword index, the search and the hint a chat message carries |
| `server/planner.ts`, `server/weather.ts` | Tasks, one-line rewrites, blocks, goals, the plan prompt and its check; the forecast |
| `server/variant.ts` | The queue of Recall Variants: a miss recovered asks for one, written and checked by two read-only runs when the agent is free |
| `server/correction.ts` | The queue of Recall Corrections: the prompt from the last answers, one scoped job at a time when the agent is free |
| `server/voice.ts`, `scripts/transcribe.py` | A spoken Recall answer turned into text with faster-whisper on this machine, offline; the recording deleted |
| `server/career.ts`, `learn.ts`, `recall.ts` | One module per feature: its notes, its prompts, the validation of what the agent returns |
| `server/openings.ts` | The watched companies, the reading of their job boards, the openings and the check of the fit the agent returns |
| `server/routines.ts` | The scheduler, the five routines, the log, proposals, menu notices |
| `server/skills.ts`, `preferences.ts`, `i18n.ts` | Skill files and their use log, the preferences note, server-side strings |
| `app/index.html`, `app/screens/` | The one page (header and chat panel) and the panels of each screen |
| `app/assets/router.js` | Shows the screen an address asks for and keeps the opened ones alive |
| `app/assets/chat.js`, `chat.css` | The one chat panel, which moves to the screen on show, and how the layout makes room when it grows |
| `app/assets/prism.js` | The prism: Three.js, isometric camera, wave shader, glow on a second canvas |
| `app/assets/planner.js`, `weather.js` | The Planner page and its Canvas 2D weather mesh |

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the full picture: the scheduler's state machine, the data model, the
chat panel's sizes and the tests. The routes are in [docs/API.md](docs/API.md), the file formats in
[docs/VAULT.md](docs/VAULT.md) and the vocabulary in [GLOSSARY.md](GLOSSARY.md).

## Tests

```bash
bun test              # or: bun run check, which runs the type check first
```

260 tests in about five seconds, with no network and no plan usage. The type check and the tests also run on every push
and pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)). The server modules run against a throwaway vault, and a
stand-in for the Claude Code CLI ([tests/fake-claude.ts](tests/fake-claude.ts)) records how it was started and answers
in the same stream format. That makes the important claims of this README checkable:

| Claim | Where it is tested |
| --- | --- |
| Changing a task rewrites one line and leaves every other byte alone, line endings included | `tests/planner.test.ts` |
| Plan items that overlap, fall outside the day or name an unknown task are dropped; a draft touches no task | `tests/planner.test.ts` |
| Chat may edit the vault, an unattended job only its own folders, a read-only job nothing | `tests/agent.test.ts` |
| No MCP server, no user settings and no shell in any mode; Upwork is denied in every mode | `tests/agent.test.ts` |
| With a connection in use, only its reading tools are allowed and every other connector is denied | `tests/connections.test.ts` |
| A calendar event title cannot bring markup, a link or a task into the vault; the plan cannot overlap an event | `tests/calendar.test.ts` |
| An API key in the environment never reaches the CLI | `tests/agent.test.ts` |
| A proposal only appends, and never outside the vault or into the agent's own folder | `tests/agent.test.ts` |
| Other sites and DNS rebinding are refused; paths cannot leave the app folder | `tests/server.test.ts` |
| A note that changed since the server read it is not overwritten; a write leaves no half-written or stray file | `tests/files.test.ts` |
| With the vault under Git, a job is one commit apart from the user's own changes, and only notes are committed | `tests/history.test.ts` |
| Search ignores accents and capitals, follows the files, and cannot be broken by what is typed | `tests/search.test.ts` |
| Every run of the agent leaves a line in the usage note | `tests/usage.test.ts` |
| A scheduled routine that fails is tried again twice, and the others do not wait for it | `tests/agent.test.ts` |
| The server calls only three job-board hosts, with a checked name; a posting cannot bring markup into the vault; the agent cannot name an opening it was not shown | `tests/openings.test.ts` |
| Only a Markdown file inside the vault, and never a hidden one, can be read through the note reader | `tests/server.test.ts` |
| The documentation's links lead to files that exist; the installer can be run twice | `tests/repo.test.ts` |
| Only coordinates rounded to two decimals are sent to the weather service | `tests/weather.test.ts` |
| English and Portuguese have the same keys; agent text cannot inject markup into the page | `tests/pages.test.ts` |
| A Variant is asked for only when a miss is recovered, once, and is written and checked read-only | `tests/variant.test.ts` |
| A Correction writes only its own file, waits while the agent is busy, and survives a restart | `tests/correction.test.ts` |
| A spoken answer is transcribed offline, outside the vault, and its recording deleted | `tests/voice.test.ts` |
| A Recall score is added up by the server from the rubric; a judge has no tool and leaves no commit; the same answers give the same schedule | `tests/recall.test.ts` |

Writing them found five bugs, each fixed and kept as a test marked `Regression`. The worst: with the vault given as a
relative path, which is how the quick start above gives it, task edits failed and the agent's write permission pointed
at a folder that did not exist. The list is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#9-tests).

## Decisions

Each one records the alternatives that were turned down and why.

| ADR | Decision |
| --- | --- |
| [0001](docs/adr/0001-vault-as-the-source-of-truth.md) | The vault is the source of truth; the server keeps no database |
| [0002](docs/adr/0002-claude-code-as-the-engine.md) | The agent is the local Claude Code CLI on a subscription, not an API |
| [0003](docs/adr/0003-unattended-agent-writes-only-its-own-files.md) | An unattended agent writes only its own files; the rest becomes proposals |
| [0004](docs/adr/0004-a-skill-is-a-file-not-an-agent.md) | A skill is a file of instructions, not a separate agent |
| [0005](docs/adr/0005-few-connections-no-vector-search.md) | Few connections and no vector search to begin with |
| [0006](docs/adr/0006-opportunities-and-travel-without-connections.md) | Travel works without connections and says what it cannot know (both screens were later removed) |
| [0007](docs/adr/0007-english-structure-two-ui-languages.md) | English structure in code and vault; the interface in two languages |
| [0008](docs/adr/0008-trip-cost-in-parts-each-with-its-own-source.md) | A trip cost is the sum of parts, each with its own source (the Travel screen was later removed) |
| [0009](docs/adr/0009-planning-lives-in-notes-in-the-obsidian-tasks-format.md) | Planning lives in notes, in the Obsidian Tasks format |
| [0010](docs/adr/0010-no-automated-access-to-upwork.md) | No automated access to Upwork: no connection, and the agent may not open its pages |
| [0011](docs/adr/0011-opportunities-screen-removed.md) | The Opportunities screen is removed: without a source it mostly reported what it could not find |
| [0012](docs/adr/0012-connections-are-account-connectors-read-only.md) | Connections are connectors of the Claude account, and the agent may only read them |
| [0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md) | The server never overwrites a note it did not just read, and never leaves half a note |
| [0014](docs/adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md) | The history of the vault is Git, and the server writes it |
| [0015](docs/adr/0015-a-keyword-index-derived-from-the-files.md) | A keyword index over the notes, derived from the files and kept in memory |
| [0016](docs/adr/0016-openings-come-from-public-job-boards-read-by-the-server.md) | Openings come from the public job boards of the companies the user watches, read by the server; the agent only judges the fit |
| [0017](docs/adr/0017-everything-kept-in-the-vault-is-in-english.md) | Everything kept in the vault is in English: the agent replies and writes in English whatever language the user uses; Portuguese is a second language of the interface only |
| [0018](docs/adr/0018-processes-on-a-board-and-a-resume-dropped-on-the-screen.md) | Processes sit on a board from a first step called "Applied"; the résumé is a file dropped on the screen |
| [0019](docs/adr/0019-tags-say-how-a-watched-company-is-followed.md) | A Tag (primary, secondary) says how often a watched company is looked at and whether it is researched; the research note is written by the server |
| [0020](docs/adr/0020-a-lesson-is-a-file-the-agent-writes-by-a-skill-of-claude-code.md) | A lesson is a file the agent writes by following a skill of Claude Code, in a folder of its own and shown sandboxed |
| [0021](docs/adr/0021-the-look-is-a-choice-of-the-device.md) | The look is a choice of the device: a dark and a light theme as two sets of the same variables, canvases inverted by a filter, and a text size that is a step added to every text; set from `Aa` in the header and kept in the browser |
| [0022](docs/adr/0022-a-process-becomes-a-track-by-a-switch.md) | Every open Process is listed in Learn and becomes a Track by a switch; every Track has a switch kept in its note, and the board shows the Cards of the Tracks that are on |
| [0023](docs/adr/0023-a-posting-link-becomes-a-process.md) | The link of a posting becomes a Process: read from its board when it is on one the server knows, by the Agent otherwise, and never fetched blindly; Learn asks before passing a posting on |
| [0024](docs/adr/0024-a-video-is-made-in-turns-with-the-server-running-the-programs.md) | A video is made in turns of the Agent, which writes only in the Card's folder, with the server running the skill's programs between them; the Agent gets no terminal |
| [0025](docs/adr/0025-travel-screen-removed.md) | The Travel screen is removed: it shared nothing with the rest of Aether, which is about work |
| [0026](docs/adr/0026-recall-agents-build-and-judge-the-server-schedules.md) | In Recall the agent writes the questions (one model writes, another checks) and judges each answer with no tool, in a lane of its own; the server adds up the score and decides when a question comes back |
| [0027](docs/adr/0027-a-spoken-answer-is-transcribed-on-this-machine.md) | A spoken answer is turned into text on this machine, with the speech model the video-lesson skill installed, and the recording is not kept |
| [0028](docs/adr/0028-the-path-is-drawn-by-a-vendored-copy-of-mermaid.md) | The Path of a Track is drawn by a copy of Mermaid kept in the repository, from the Prerequisites written on each Card; the server writes the same diagram into the note for Obsidian |
| [0029](docs/adr/0029-the-cover-of-a-card-is-an-svg-the-agent-writes-by-hand.md) | The Cover of a Card is one still SVG the Agent writes by hand from the `anatomy` skill, accepted only as a plain drawing and shown as an image; the diagrams of a Lesson follow `diagram-design` when it is installed |

## What was measured

Each figure is from a single run with Claude Sonnet during development, so treat them as orders of magnitude. "Usage" is
the cost the CLI reports for the job: what it would cost at API prices. On a subscription it is not a charge; it draws on
the plan's usage limit.

| Job | Duration | Usage (USD-equivalent) |
| --- | --- | --- |
| A chat question answered from the notes | not timed | 0.02 to 0.06 |
| Morning brief (the server gathers the facts first) | 5 s | 0.02 |
| Plan of the day (the server gathers the facts first) | 6 s | 0.02 |
| A Planner chat request that edited two notes | not timed | 0.17 |
| Interview dossier, written to the vault | 41 s and 48 s | 0.15 |

From now on every run is on record: each one leaves a line in the month's usage note (`Aether/Usage/2026-11.md`) with its
kind, mode, model, time, cost and result, and `bun scripts/usage.ts` gives the count, the median and the 90th percentile
for each kind of job. The table above stays as measured; the note will say what a month of real use looks like.

Two design choices came from these numbers. The brief and the plan are fast and cheap because the server computes the
facts and the agent only prioritizes. The dossier routine runs only in the two days before a dated interview step
instead of daily.

## Limitations

- **One connection is wired in**, Google Calendar, read only. There is no e-mail; see
  [Connections and MCP servers](#connections-and-mcp-servers).
- **Search is by word, not by meaning.** "money" does not find a note about choosing a bank that never says money, and
  a match has to start a word.
- **The history needs the vault to be a Git repository**, which Aether does not do on its own, and there is no undo
  button: undoing a job is `git revert` in the vault. An edit made in Obsidian while a job runs lands in that job's commit.
- **No person has clicked through it yet.** The server, the agent's permissions and the file formats are covered by the
  automated tests, and real agent runs were made during development. The pages were checked with headless Chrome
  captures and scripted clicks; dragging with a mouse and the browser's location prompt were not.
- **The schedule shows the calendar as of the last sync.** Events are copied once a morning (or with **Run now**), by an
  agent job that uses plan usage each time; an event created at noon appears the next morning.
- **Screens stay in memory.** A screen that was opened keeps running off the page, which is what lets a reply or a
  timer survive a change of screen. With five screens that is cheap; with many more they would need to be let go.
- **Overlapping blocks are drawn on top of each other**, and a block's length can only be changed by the agent or in
  the note.
- **The morning plan may lack the weather.** A routine has no browser to ask for the location, so it uses the city in
  the preferences or the last place the Planner asked about since the server started.
- **Linux only so far**, single user, and the agent only works while the computer is on and the Claude login is valid.
- **The note reader only reads.** A click on a note opens its text in the Notes panel; to change it, use Obsidian
  or ask the agent.
- **Openings come from three hiring services** (Greenhouse, Ashby, Lever). A company on another one cannot be watched
  yet. The fit is judged from a title, a place and a team, not from the text of the posting: it is a shortlist to open
  and read.

## Repository

| Path | Contents |
| --- | --- |
| `server/` | The local server: routing, the vault, the agent, and one module per feature |
| `app/` | The page, the five screens and their modules |
| `tests/` | The automated tests and the stand-in for the Claude Code CLI |
| `demo/vault/` | A sample vault produced by real agent runs |
| `docs/` | Architecture, API, vault layout, decision records, and the [record of the build](docs/process) |
| `deploy/` | The systemd user unit and a launcher that opens Aether in its own window |
| `.github/` | The checks that run on every push: the type check and the tests |
| `scripts/` | `install.sh`, the set-up for this machine; `usage.ts`, the summary of the usage notes; `search-eval.ts`, the search measured against known answers; a one-off vault migration from the Portuguese structure to the English one; `walk.py`, a scripted browser walk through the screens (run it against a test vault with the stand-in agent: it sends a chat message) |
| `design/`, `Assets/` | The brief, sketches, and the generated images and videos the screens were built from |

The project was designed and built in conversation with Claude Code, phase by phase: an interview to settle the
vocabulary and the decisions, image and video proposals for each screen, a live page rebuilt from the chosen one, then
the port to the real server, each phase approved before the next. [ROADMAP.md](ROADMAP.md) lists what is built, what was
confirmed by testing and what is next.
