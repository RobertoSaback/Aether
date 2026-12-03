# Architecture

Aether is three things on one machine: a set of static pages, a small Bun server, and a folder of Markdown files. The
"thinking" is done by the Claude Code CLI, which the server starts as a child process for each job.

There is no database, no build step, no framework and no cloud component. The server is a handful of TypeScript files
with no dependencies beyond the Bun runtime; the pages are plain HTML, CSS and ES modules, with Three.js loaded from a CDN and Mermaid kept in `app/assets/vendor`
for the Path of a Track ([ADR 0028](adr/0028-the-path-is-drawn-by-a-vendored-copy-of-mermaid.md)).

Contents: [System context](#1-system-context) · [One chat message](#2-one-chat-message-end-to-end) ·
[Agent permission modes](#3-agent-permission-modes) · [Scheduler](#4-the-scheduler) · [Data model](#5-data-model) ·
[Code map](#6-code-map) · [Planning](#7-planning-in-notes) · [One page](#8-one-page-one-chat-panel) · [Tests](#9-tests) ·
[Writes, history and usage](#10-writes-history-and-usage) · [Search](#11-search) · [Openings](#12-openings)

## 1. System context

```mermaid
flowchart LR
    user(["User"])
    obsidian["Obsidian"]

    subgraph machine["The user's computer"]
        subgraph browser["Browser"]
            pages["One page, five screens: HTML, CSS, ES modules, Three.js"]
        end
        server["Bun server on 127.0.0.1:8731"]
        claude["Claude Code CLI, one child process per job"]
        vault[("Vault: a folder of Markdown files")]
    end

    anthropic["Anthropic, subscription login"]
    web["Public web"]

    user --> pages
    user --> obsidian
    pages -- "JSON, NDJSON, SSE" --> server
    server -- "reads and writes files" --> vault
    server -- "spawns with a tool allow-list" --> claude
    claude -- "reads, and writes where allowed" --> vault
    claude --> anthropic
    claude -- "WebSearch, WebFetch" --> web
    obsidian -- "edits the same files" --> vault
    vault -. "file watcher" .-> server
```

Four decisions shape everything else:

- **The vault is the only source of truth** ([ADR 0001](adr/0001-vault-as-the-source-of-truth.md)). Every request re-reads
  the files. Structured data (interview processes, learning tracks, tasks, the routine log) is stored as readable
  notes in a small format the server owns, described in [VAULT.md](VAULT.md). Whatever Aether writes appears in Obsidian,
  and an edit made in Obsidian reaches the open page through a file watcher and a server-sent event.
- **The agent is the locally installed Claude Code** ([ADR 0002](adr/0002-claude-code-as-the-engine.md)). The server runs
  `claude -p` with the user's subscription login instead of calling an API with a key. That is the supported way to spend
  a subscription from a local program, and it gives the agent file tools and web search without any extra integration.
- **The server binds to loopback only** and rejects any request whose `Host` or `Origin` is not `localhost`, which closes
  the door on other websites and on DNS rebinding. There is no login because there is one user and one machine.
- **Few moving parts** ([ADR 0005](adr/0005-few-connections-no-vector-search.md)). One Connection is wired in, Google Calendar, read only ([ADR 0012](adr/0012-connections-are-account-connectors-read-only.md)), and
  there is no vector index: the agent finds notes with text search, helped by a keyword index the server derives from
  the files ([section 11](#11-search)).

## 2. One chat message, end to end

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant P as Page (app.js + prism.js)
    participant S as Server (agent.ts)
    participant C as Claude Code CLI
    participant V as Vault

    U->>P: types a message, presses Enter
    P->>P: prism.speak(true), the whole prism starts to pulse
    P->>S: POST /api/chat { text, model }
    S->>V: read today's Conversation (session id)
    S->>C: spawn claude -p with a tool allow-list, resuming the session
    loop while the agent works
        C->>V: Read / Grep / Edit a note
        C-->>S: stream-json line (tool_use or text_delta)
        S-->>P: NDJSON step { action, note } or text { delta }
        P->>P: light the layer of that note, render the partial reply
    end
    C-->>S: result { session_id, total_cost_usd }
    S->>V: append both messages to the Conversation note
    S-->>P: NDJSON done { cost, time }
    P->>S: GET /api/state
    P->>P: prism.speak(false), cited layers stay selected
```

What is worth noticing:

- **The prism shows the agent's attention.** The server does not ask the agent which notes it used. It watches the CLI's
  tool stream, sees every `Read`, `Edit` and `Write`, maps the file path to a note id, and forwards it. The page lights
  the matching layer while the reply is still being written. The same observation records which [skill](#5-data-model)
  was used.
- **Two streaming formats, translated in the middle.** The CLI emits Claude Code's `stream-json`; the server reduces it
  to four event types (`text`, `step`, `done`, `error`) as newline-delimited JSON, which is all the page has to know.
  The event list is in [API.md](API.md).
- **The server sends codes, not sentences.** A step is `{ action: "reading", note: "Projects/Portfolio.md" }`; the page
  turns it into "reading Portfolio…" in the interface language
  ([ADR 0007](adr/0007-english-structure-two-ui-languages.md)).
- **Memory is the CLI's session plus the vault.** The session id is stored in the day's Conversation note, so the next
  message resumes it. A new day starts a new session; older conversations remain readable notes.
- **One job at a time.** A single lock covers chat, on-demand jobs and routines. A second request gets an error event
  instead of a second process.
- **The message arrives with a place to look.** Before starting the CLI the server searches its index for the words of
  the message and adds the paths of the best five Notes ([section 11](#11-search)). The Conversation keeps only what the
  user wrote.
- **Closing the tab aborts the job.** The request's abort signal kills the child process, and the Conversation note
  records the interruption.

## 3. Agent permission modes

The agent can do real damage to personal notes, so what it may touch is not left to the prompt. Each job starts the CLI
with an explicit tool list and an allow-list of paths, in `dontAsk` mode, where anything not on the list is denied by
Claude Code itself. There is no shell tool in any mode
([ADR 0003](adr/0003-unattended-agent-writes-only-its-own-files.md)).

| Mode | Used by | Tools | May write to |
| --- | --- | --- | --- |
| **Chat** | Chat, on-demand dossier | Read, Glob, Grep, Edit, Write, WebSearch, WebFetch | The whole vault |
| **Unattended** | The dossier routine | Same as chat | `Aether/**` and `Interviews/**/Dossier.md` only |
| **Read-only** | Morning brief, the Plan of the day, reading a posting link, the Fit of new Openings, the Research on a company, the breakdown of a Track, writing and checking Recall Questions and Variants | Read, Glob, Grep, WebSearch, WebFetch | Nothing |
| **Scoped** | The Lesson of a Card; a Recall Correction (its one file) | Same as chat | `Learn/<track>/lessons/<card>/**` only ([ADR 0020](adr/0020-a-lesson-is-a-file-the-agent-writes-by-a-skill-of-claude-code.md)) |
| **Judge** | The Score of a Recall Attempt | None (`--tools ""`), no MCP server, rules of its own | Nothing; it runs in a lane of its own, one at a time, beside the other jobs, and leaves no commit ([ADR 0026](adr/0026-recall-agents-build-and-judge-the-server-schedules.md)) |

```mermaid
flowchart TD
    job["A job for the agent"] --> present{"Is the user present and asking for it?"}
    present -- "yes: chat, dossier on demand" --> chat["Chat mode: may write anywhere in the vault"]
    present -- "no: a routine" --> needs{"Does the job have to write a note itself?"}
    present -- "yes, but the result is data: plan, posting" --> ro
    needs -- "yes: dossier routine" --> unattended["Unattended mode: may write only Aether/ and Dossier.md"]
    needs -- "no: brief" --> ro["Read-only mode: no Edit, no Write"]

    ro --> returns["Agent returns a JSON block"]
    returns --> validate["Server validates, dedupes, drops malformed items"]
    validate --> write["Server writes the note"]

    unattended --> change{"Wants to change one of the user's notes?"}
    change -- "cannot: denied by the allow-list" --> proposal["Becomes a Proposal the user accepts or rejects"]
```

- **Read-only jobs return data, and the server writes.** A plan or the fit of an opening ends with a JSON block. The server
  checks every item (a link must be a link, a plan item a free slot, a fit must be one of three values), removes
  duplicates and anything the user already discarded, and only then writes the note. The agent never holds the pen.
- **Proposals are the only way an unattended agent reaches the user's notes.** A proposal is a note of its own. Accepting
  it appends text to the end of the target note; it never deletes or rewrites.
- **All three modes were tested by asking the agent to break the rule.** In chat mode, reading `/etc/hostname` and
  writing outside the vault were denied. In unattended mode, editing a user note and creating a note at the vault root
  were denied, while writing under `Aether/` succeeded.

## 4. The scheduler

Routines are scheduled by the server itself, with a one-minute tick, because nothing else can reach local files: cloud
schedulers do not see the vault, and the CLI's own scheduled tasks live only while a session is open.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Checking: every minute
    Checking --> Idle: agent busy or a routine already running
    Checking --> Idle: nothing due
    Checking --> Running: first enabled routine whose time has passed and that has not run today
    Running --> Logged: result is ok, or an error with no attempt left
    Running --> Waiting: a scheduled run failed, 5 then 15 minutes
    Waiting --> Idle: entry added to the log, last run not saved, so it is still due
    Running --> Silent: nothing to do
    Running --> Idle: could not take the lock, retry next minute
    Logged --> Idle: last run saved, entry added to the log
    Silent --> Idle: last run saved, no log entry
```

| Routine | Default time | Mode | What it does |
| --- | --- | --- | --- |
| `openings` | 07:30, every 3 days | Read-only | Reads the job boards of the Watches itself, then asks the Agent which of the new Openings fit the user; the Agent is not started when no board has anything new ([ADR 0016](adr/0016-openings-come-from-public-job-boards-read-by-the-server.md)) |
| `research` | 07:35, daily | Read-only | For the Watches with a Tag, as often as the Tag says: reads their boards, has the Agent research each company whose Tag asks for it (the server writes the note) and has what is new judged ([ADR 0019](adr/0019-tags-say-how-a-watched-company-is-followed.md)) |
| `calendar` | 07:40 | Read-only | Copies the events of the next 14 days from Google Calendar into `Aether/Planner/Calendar.md`; does nothing while the Connection is not in use |
| `dossier` | 07:45 | Unattended | Refreshes the Dossier of Processes with a Step dated today or in the next 2 days |
| `brief` | 08:00 | Read-only | Writes the morning brief, opens the day's Conversation with it, may leave up to 2 Proposals; then drafts today's Plan if there is none |

- **Order matters.** Routines are checked in a fixed order, one per tick, so the brief runs last and can report what the
  others found.
- **Not every Routine is daily.** Each has an `every`, the days between its runs; "due" is then "the time has passed and
  it last ran that many days ago", which also catches up a run missed while the computer was off.
- **A failure is tried again, twice.** A scheduled run that ends in an error is logged and left due; the scheduler
  passes over it until 5 minutes later, then 15, and the Routines after it run meanwhile. The third failure counts as
  the day's run. The count is kept in memory: a restart simply runs what is due. A run started by hand is not retried.
- **Catch-up happens once.** "Due" means "the time has passed and it has not run today", so a routine missed while the
  computer was off runs when the server starts, and whole missed days do not pile up.
- **State lives in the vault.** The schedule and the last-run timestamps are in `Aether/Routines/Routines.md`; the last
  60 runs are in `Aether/Routines/Log.md`, with duration and usage.
- **The server gathers the facts.** For the brief, the server computes what has a date and what is stale and hands that
  to the agent, which only has to prioritize and write. That run took 5 seconds.
- **The dossier routine is deliberately narrow.** Refreshing every active Process every day was the first design; it
  became "only in the days before a dated Step" after measuring what a dossier costs.

## 5. Data model

Every entity is a note or a card inside a note. Paths and field names are in [VAULT.md](VAULT.md).

```mermaid
erDiagram
    VAULT ||--o{ NOTE : contains
    NOTE ||--o| LAYER : "is shown as, if recent"
    NOTE ||--o| PROJECT : "is, when type is project"
    PROCESS ||--|{ STEP : "has, in order"
    PROCESS ||--o| DOSSIER : "is prepared by"
    PROCESS ||--o{ RESPONSE : "records, with a date"
    WATCH ||--o{ OPENING : "lists, as its board does"
    OPENING ||--o| PROCESS : "becomes, when applied to"
    SKILL ||--o| ROUTINE : "may guide"
    ROUTINE ||--o{ RUN : logs
    ROUTINE ||--o{ PROPOSAL : "may create"
    PROPOSAL }o--|| NOTE : "appends to, once accepted"
    SKILL ||--o{ USE : "is recorded in"
    USE }o--o{ NOTE : touched
    SKILL }o--o{ CONNECTION : "may use"
    CONVERSATION ||--|{ MESSAGE : holds
    NOTE ||--o{ TASK : "holds, as checkbox lines"
    TASK ||--o{ BLOCK : "gets time through"
    GOAL ||--o{ TASK : "is advanced by"
    PLAN ||--o{ BLOCK : "becomes, item by item, when accepted"
    CARD ||--o{ QUESTION : "is recalled through"
    QUESTION ||--o{ ATTEMPT : "is answered in"

    NOTE {
        string id "path relative to the vault"
        string title
        datetime modified
        string priority "high, medium or empty"
        bool pinned
    }
    PROCESS {
        string company
        string role
        string currency
        string mode "remote, hybrid, onsite"
        string outcome "hired, rejected, withdrawn"
    }
    STEP {
        string name
        bool done
        datetime when
    }
    SKILL {
        string description "when to use"
        string instructions
    }
```

- **A layer is a view, not a thing.** The 30 most recently modified notes are layers; the rest are the base of the prism.
  Notes that are the agent's bookkeeping (conversations, search results, the log) are never layers, or the prism would
  fill with machine output instead of ideas.
- **A skill is a file** ([ADR 0004](adr/0004-a-skill-is-a-file-not-an-agent.md)). The server lists the skills in the
  system prompt; the agent reads the file when a request matches. A use is recorded when the server sees that read in
  the tool stream, along with the notes touched in the same job. Clicking a skill on the home screen lights those notes.

## 6. Code map

| Path | Responsibility |
| --- | --- |
| `server/server.ts` | HTTP routing, static files, origin check, file watcher and SSE |
| `server/vault.ts` | Scans the vault, parses front matter, decides layers, important notes and projects |
| `server/files.ts` | Reads and writes of notes: `load` remembers what a piece of work read, `store` replaces the file in one step and refuses to overwrite a note that changed |
| `server/history.ts` | The commits that record each job when the vault is a Git repository |
| `server/usage.ts` | The line every run of the agent leaves in the month's usage note, and its summary |
| `server/search.ts` | The keyword index in memory, the search, and the hint a chat message carries |
| `server/agent.ts` | Spawns Claude Code, the permission modes, stream translation, the job lock and the judge's lane, conversations |
| `server/cards.ts` | The card format: parsing and writing `### Title` / `- field: value` notes, link normalization |
| `server/career.ts` | Processes, Steps, Responses, the dossier prompt |
| `server/openings.ts` | Watches, the three job-board services and the reading of a board, Openings, the Fit prompt and the check of what the agent returns |
| `server/learn.ts` | Tracks, Sections and Cards, the breakdown prompt and the check of what the agent returns (Prerequisites with no loop, Weights, Resources), the Path written as Mermaid, the Path and Resources prompts, the Lesson prompt built from the installed skill |
| `server/variant.ts` | Recall Variants: the queue that writes, one at a time when the agent is free, a Question from another angle for each miss recovered, with a write run and a check run, both read-only |
| `server/correction.ts` | Recall Corrections: the request kept in the Question's note, the queue that writes one at a time when the agent is free (a scoped job with only its file), the prompt built on the `lesson` skill and the user's answers, the typical cost from the Usage notes |
| `server/voice.ts`, `scripts/transcribe.py` | A spoken Recall answer: the recording written outside the Vault, faster-whisper run offline with the video-lesson skill's Python, the folder deleted ([ADR 0027](adr/0027-a-spoken-answer-is-transcribed-on-this-machine.md)) |
| `server/recall.ts` | Recall: the Question notes, the prompts that write, check and judge them, the Score added up from the rubric, the schedule (SM-2 on four bands of the Score), the queue of a session (a Track with an interview in the next seven days first) and the scoreboard |
| `server/connections.ts` | Which connectors the account has, which are in use, and the tools the agent gets for them |
| `server/calendar.ts` | The calendar sync: the prompt, the check of what the agent returns, the note the Planner reads |
| `server/preferences.ts` | The Preferences note |
| `server/planner.ts` | Tasks scanned from checkbox lines, one-line rewrites, the day and week notes of the Planner (Blocks, focus time, Goals), the Plan prompt and the check of what the agent returns |
| `server/weather.ts` | The hourly forecast from Open-Meteo, by coordinates or city name, cached in memory |
| `server/routines.ts` | The scheduler, the five routines, the log, Proposals, Notices |
| `server/skills.ts` | Skill files, the use log, the list of Connections, the Routine a Skill guides |
| `server/i18n.ts` | Server-side strings in English and Portuguese |
| `app/assets/interviews.js`, `board.js` | The Interviews screen: the Board of Processes, with its plain functions apart so they can be tested |
| `app/assets/prism.js` | The prism: Three.js, orthographic isometric camera, wave shader, glow on a second canvas |
| `app/assets/app.js` | The home screen |
| `app/assets/planner.js` | The Planner screen: Schedule (day and week), Tasks, Goals, Progress, the Timer (kept in the browser) and the Routines sheet |
| `app/assets/learn.js` | The Learn screen: the bar that starts a Track, the board of Cards (edited, dragged, ticked) and the window of a Card with its Lesson |
| `app/assets/recall.js`, `recall.css` | Recall, a mode of Learn that takes the place of its panels: the queue of the session, one Question, the Score with its rubric, the Feedback and the Model answer, the scoreboard |
| `app/assets/weather.js` | The weather strip: a Canvas 2D mesh whose height follows temperature, rain or wind and whose motion follows the sky |
| `app/assets/cities.js` | The cities of the busiest airports, which name the place the browser detected for the weather |
| `app/assets/*.js` | One module per screen, plus the shared menu, i18n, Markdown renderer and stream reader |
| `scripts/install.sh` | Writes the systemd unit and the launcher for this copy of the repository; can be run again |
| `scripts/usage.ts`, `scripts/search-eval.ts` | The summary of the usage notes by kind of job; the search measured against questions with a known answer |
| `scripts/migrate-vault.ts` | One-off migration of a vault from the Portuguese structure to the English one |
| `deploy/aether.service` | systemd user unit that starts the server at login |

## 7. Planning in notes

The Planner has no data of its own ([ADR 0009](adr/0009-planning-lives-in-notes-in-the-obsidian-tasks-format.md)). A
Task is a checkbox line wherever the user wrote it; the day note and the week note in `Aether/Planner/` hold what has no
other home: Blocks, focus time, the Plan and the Goals. Formats are in [VAULT.md](VAULT.md#tasks-and-the-planner).

```mermaid
sequenceDiagram
    participant P as Planner page
    participant S as Server
    participant C as Claude Code CLI, read-only
    participant V as Vault

    P->>S: POST /api/planner/plan?day (place for the weather)
    S->>V: scan every checkbox line, read the day and week notes
    S->>S: number the open Tasks, list busy times, fetch the forecast
    S->>C: one prompt with the facts
    C-->>S: JSON: task number, start, minutes, why
    S->>S: drop unknown tasks, overlaps and items outside the day
    S->>V: write the Plan section of the day note
    S-->>P: done { planned, note }
    P->>S: POST /api/planner/plan/accept { id }
    S->>V: append ^t-id to the Task line, add a Block line, remove the Plan line
    S-->>P: the whole Planner again
```

- **One line is rewritten, never the note.** A change carries the Task reference (note, line number, raw text). The
  server finds the line by number and, if the note changed in the meantime, by its text; if it is gone the request fails
  and the page reloads. Line endings and everything else in the note are preserved.
- **Identity is added only when needed.** A Task gets an Obsidian block id (`^t-xxxxxx`) the first time it receives a
  Block or focus time. Until then, and in the Plan, it is named by note and text, so a draft never touches a user note.
- **The agent sees numbers, not paths.** The prompt lists the open Tasks numbered; the reply refers to those numbers.
  The server keeps the list it offered and maps the numbers back, so the agent cannot invent a Task or point at a file.
- **What is derived is not stored.** A day's progress, a Goal's progress and "overdue" are computed on each request.
  Nothing is moved at midnight.
- **The Timer is the browser's.** It keeps its end time in local storage, survives a reload, and sends only whole
  minutes of focus to the server, which appends one line to the day note.
- **The chat receives the screen.** A message sent from the Planner carries the day on screen; the server adds the Tasks,
  Blocks, Plan and Goals of that day and the rules for writing them, and the Conversation keeps only what the user wrote.

## 8. One page, one chat panel

Aether is one document. `app/index.html` holds the header and the chat panel; each screen is a file of panels in
`app/screens/` and a module in `app/assets/`. The router (`router.js`) does three things when an address is asked for:

```mermaid
flowchart LR
    link["A click on a link, back or forward, or the first load"] --> known{"Screen opened before?"}
    known -- no --> build["Fetch its panels, make its stage, run its module once"]
    known -- yes --> swap
    build --> swap["Take the current stage off the page, put this one on, move the header into it"]
    swap --> show["Call the screen's show(): it takes the chat panel and reads the address"]
```

- **Opened screens are kept, not rebuilt.** A stage taken off the page keeps its elements, its data and its timers, and
  its module keeps running. So a reply being written, a Dossier being built or a running Timer survive a change of
  screen, and coming back is instant. A screen's module looks up elements inside its own stage, never in the document,
  which is what lets it work while off the page.
- **Only one stage is in the document at a time**, so the screens can go on using the same ids and icon names, and each
  keeps its own stylesheets: all are loaded once and only those of the screen on show are switched on.
- **Off the page means quiet.** The 3D canvases skip their frames, and a change in the vault is only remembered: the
  screen reloads when it is shown again. There is one event stream for the whole page.
- **The chat panel is a single element.** It moves to the stage of the screen on show. Each screen registers what is
  specific to it: the context it adds to a message (the day on screen, on the Planner), what a note link does, and what to
  reload when the agent finishes. Every registered screen hears that the agent started, read a note or finished, so the
  prism on Home stops pulsing even when the reply ends on the Planner.

No framework was needed for this, and the choice is deliberate: the screens are mostly canvases and hand-placed panels
on a fixed stage, where a virtual DOM has little to offer.

The panel also owns its size. Two switches and one mode, kept per browser:

```mermaid
stateDiagram-v2
    direction LR
    Normal --> Wide: ↔
    Normal --> Tall: ↕
    Wide --> WideTall: ↕
    Tall --> WideTall: ↔
    WideTall --> Tall: ↔
    WideTall --> Wide: ↕
    Wide --> Normal: ↔
    Tall --> Normal: ↕
    Normal --> Full: ⛶
    Wide --> Full: ⛶
    Tall --> Full: ⛶
    WideTall --> Full: ⛶
    Full --> Normal: ⛶ or Esc
```

- **Wide**: the left column steps out, the middle of the screen slides over at full size, and the chat's column takes
  the freed width. Nothing is scaled, so the canvases stay sharp; the screens that read the pointer on a canvas (the
  prism) add the shift back.
- **Tall**: the panel above the chat folds to its title bar, and a click on it opens it again.
- **Full**: only the header and the conversation, in a column narrow enough to read.

The layout is CSS only (`chat.css`): the module tags each panel as `left`, `mid` or `side` and sets a class on the stage;
three custom properties per screen say where its columns are.

## 9. Tests

`bun test` runs 257 tests in about five seconds, with no network and no plan usage; `bun run check` runs the type check
first, and both run on every push and pull request. Two things make that possible:

- **A throwaway vault.** A preload points the server modules at an empty temporary folder; each test writes the notes it
  needs and then reads the files back. Since the vault is the database, asserting on file contents is asserting on state.
- **A stand-in for the CLI.** `tests/fake-claude.ts` is started in place of Claude Code. It records its arguments, the
  prompt, the working directory and whether an API key reached it, and answers in the same `stream-json` format with
  whatever the test left for it. So the permission modes are asserted on the exact arguments the real CLI would get.

| File | What it pins down |
| --- | --- |
| `planner.test.ts` | One-line rewrites byte for byte, line endings, path checks, Blocks, Goals, ISO weeks, and every way a Plan item is dropped |
| `agent.test.ts` | The permission modes, no MCP and no settings in any mode, the Upwork deny rule, the conversation note, the job lock, Routines and Proposals |
| `vault.test.ts` | Front matter, layers, cards, Processes, Preferences, Skills, the language |
| `weather.test.ts` | The forecast, with a mocked service, including the rounding of coordinates |
| `server.test.ts` | The real server as a child process: origin and host checks, path traversal, the API, a chat and a Plan end to end, the event stream |
| `connections.test.ts` | A Connection is in use only when connected and listed by a Skill; the agent then gets its reading tools and no other connector |
| `calendar.test.ts` | Which events are kept, that a title cannot inject anything into the vault, that the Plan cannot overlap an event, the sync Routine |
| `pages.test.ts` | Both languages have the same keys, every text and file a page asks for exists, the chat's Markdown cannot inject markup |
| `learn.test.ts` | Tracks as notes, every change to a Card or a Section, what is kept of a breakdown, the scoped mode of a Lesson and the path of its file; the turns of a video with a stand-in for the skill |
| `files.test.ts` | One-step writes that leave nothing behind, and every way a write is refused because the note changed |
| `history.test.ts` | On real throwaway repositories: one commit per job apart from the user's changes, only Notes committed, off when the vault is not a repository |
| `usage.test.ts` | The line each kind of run leaves, the table it makes, the summary |
| `variant.test.ts` | When a Variant is asked for (a miss recovered, also by a contest), the two read-only runs, the days it waits, a Variant the checker drops, waiting while the agent is busy, a Weak point put back |
| `correction.test.ts` | Asking for a Correction, its prompt, the pen on its one file, a run that writes nothing, waiting while the agent is busy, resuming after a restart, the folder following its Card |
| `voice.test.ts` | A spoken answer with a stand-in transcriber: offline, outside the Vault, the recording deleted on success and failure, one at a time, the microphone offered only when a transcriber is there |
| `recall.test.ts` | The schedule on each band of the Score, the Score added up from the rubric, weights that add up to 100, what is kept of the written and checked Questions, an Attempt and a contest, the queue and the scoreboard, the queue before an interview, the judge's lane with no tool and no commit |
| `search.test.ts` | Accents, capitals, word starts, ranking, the index following the files, queries that cannot break it, the hint in the chat |
| `openings.test.ts` | With a mocked board: which addresses the server may call, what is kept of a posting, a second reading, every way a Fit is dropped, the Routine and its three days, Responses, a Skill guiding a Routine |
| `repo.test.ts` | Links in the documentation, the decision records listed, the test count the documents give; the installer run twice into an empty home |

Bugs found while writing them, each now with a test marked `Regression`: a vault given as a relative path or with a
trailing slash broke task edits and the agent's write permission (this is how the quick start gives it); `#12` in a
task was read as a tag and vanished from its text; a quote in a company name came back with backslashes; a malformed
URL answered 500; broken JSON in a request leaked the parser's message. One was a bug of a test: bun runs tests in UTC
and the server it started did not, so after 21:00 in Brazil the two disagreed on what day it was.

## 10. Writes, history and usage

Three things happen around every change to the vault, none of which the features know about.

```mermaid
sequenceDiagram
    participant W as A request, a job or a routine
    participant F as files.ts
    participant V as Vault
    participant G as Git, if the vault is a repository

    Note over W,G: before a job
    W->>G: commit what changed since the last commit, as "Changes outside the agent"
    Note over W,V: any write of the server
    W->>F: load(note)
    F->>V: read
    F-->>W: text, remembered for this piece of work
    W->>F: store(note, new text)
    F->>V: read again
    alt the note is still what was read
        F->>V: write a temporary file, rename it over the note
    else it changed meanwhile
        F-->>W: refused, nothing written (409 to the page)
    end
    Note over W,G: after a job
    W->>V: append one line to Aether/Usage/YYYY-MM.md
    W->>G: commit what the job did, named after the job
```

- **A piece of work remembers what it read** ([ADR 0013](adr/0013-the-server-never-overwrites-what-it-did-not-read.md)).
  One request, one job or one routine run is a context of its own (Node's `AsyncLocalStorage`, which follows the awaits).
  `load` records the text of each note read in it; `store` compares before writing. No feature passes a version around,
  and a new one is covered without knowing. A write that read nothing first is not checked.
- **The rename is what makes a write whole.** The temporary file sits in the same folder, so the rename stays on one
  file system and is a single step. Its name starts with a dot, which the watcher, the scan and Obsidian ignore.
- **Two commits around a job** ([ADR 0014](adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md)). The
  first takes what the user and the screens changed; the second is the job. The server runs `git` itself, as "Aether",
  with hooks and signing off; the agent has no shell and never touches the history. Only `*.md` is committed. A commit
  that fails is skipped: the job matters more than its record.
- **One line per run.** `agent.ts` has a single function that starts the CLI, so the usage line is written there and
  covers the chat, on-demand jobs and routines alike: when, kind, mode, model, seconds, cost, result.

## 11. Search

```mermaid
flowchart LR
    q["Words typed on the home screen,<br>or a chat message"] --> words["Keep the meaningful words:<br>no accents, no common words"]
    words --> fresh["Compare every note's time and size<br>with what was indexed"]
    fresh -- "new or changed" --> index[("FTS5 table in memory:<br>title, readable text")]
    fresh -- "gone" --> index
    index --> rank["Match any word by its start;<br>rank, title counting six times"]
    rank --> page["Home: the list becomes the results"]
    rank --> hint["Chat: the best five paths<br>go to the agent with the message"]
```

- **The index is derived** ([ADR 0015](adr/0015-a-keyword-index-derived-from-the-files.md)). It is a SQLite FTS5 table in
  memory (SQLite ships inside Bun). Nothing is stored, a restart rebuilds it on the first search, and each search brings
  it up to date first, so it cannot disagree with the files for longer than one search.
- **What is indexed is what a person reads.** The title on its own, and the text without the marks of Markdown, so the
  piece shown with each result is a sentence and not syntax. The Notes covered are the ones the prism covers.
- **A query cannot break it.** Only letters and digits survive, each word is quoted, and words are joined by OR.
- **The agent gets paths, not text.** The hint names up to five Notes and says they may be unrelated; reading them is
  still the agent's decision, through the tools its permission mode allows.
- **Measured, not judged.** `scripts/search-eval.ts` runs a file of questions with known answers and prints how often
  the Note is among the first results, so a change to the index can be compared before and after.

## 12. Openings

```mermaid
sequenceDiagram
    participant R as Routine, every 3 days (or "Check now")
    participant S as Server (openings.ts)
    participant B as Job board of each Watch
    participant C as Claude Code CLI, read-only
    participant V as Vault

    R->>S: run
    loop each active Watch not read in the last hour
        S->>B: GET the list of postings (fixed host, checked name, no login)
        B-->>S: JSON
        S->>S: one short line per field, https links only, no duplicates
        S->>V: rewrite Openings/Company.md, keeping each known posting's Fit and state
    end
    alt some Opening has no Fit yet
        S->>C: résumé, work preferences, the Skill's instructions, numbered titles
        C-->>S: JSON: number, high or medium, one sentence
        S->>S: keep numbers that were offered and the two levels, the rest is low
        S->>V: write the Fit on each Opening
    else nothing new
        S-->>R: done, the Agent was not started
    end
```

- **The server reads, the Agent judges** ([ADR 0016](adr/0016-openings-come-from-public-job-boards-read-by-the-server.md)).
  Reading a board is a plain request that uses none of the plan. The Agent sees only titles, places and teams, numbered,
  and answers with numbers; it cannot name a posting that was not offered.
- **A posting is judged once.** Its Fit stays on the card across readings; a posting whose title changed is judged again.
  What the Agent leaves out of its answer becomes `low`, so it is not asked about a second time.
- **The note is the board.** Each reading replaces the company's list. A dismissed Opening stays dismissed while the
  posting is up; one the user applied to stays even after the posting is taken down, and points at its Process.
- **One board failing does not stop the others.** The failure is written on the Watch and shown on the screen.
- **New means new to the user.** The menu dot counts the Openings worth a look that arrived after the list was last
  opened; opening the list clears it, and the cards stay marked until the list is left.
- **A new résumé starts over.** Dropping one on the screen clears the Fit of every Opening the user has not acted on;
  the Routine then judges them a batch at a time, up to six runs of the Agent in one run
  ([ADR 0018](adr/0018-processes-on-a-board-and-a-resume-dropped-on-the-screen.md)).
- **A Skill guides the Routine.** A Skill whose header says `routine: openings` has its instructions put into the job,
  and its use recorded with the company notes touched. The Dossier takes one the same way.
