# Architecture

Aether is three things on one machine: a set of static pages, a small Bun server, and a folder of Markdown files. The
"thinking" is done by the Claude Code CLI, which the server starts as a child process for each job.

There is no database, no build step, no framework and no cloud component. The server is a handful of TypeScript files
with no dependencies beyond the Bun runtime; the pages are plain HTML, CSS and ES modules, with Three.js loaded from a CDN.

Contents: [System context](#1-system-context) · [One chat message](#2-one-chat-message-end-to-end) ·
[Agent permission modes](#3-agent-permission-modes) · [Scheduler](#4-the-scheduler) · [Data model](#5-data-model) ·
[Opportunity lifecycle](#6-lifecycle-of-an-opportunity) · [Code map](#7-code-map) · [Planning](#8-planning-in-notes)

## 1. System context

```mermaid
flowchart LR
    user(["User"])
    obsidian["Obsidian"]

    subgraph machine["The user's computer"]
        subgraph browser["Browser"]
            pages["Six static pages: HTML, CSS, ES modules, Three.js"]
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
  the files. Structured data (interview processes, saved searches, flight queries, the routine log) is stored as readable
  notes in a small format the server owns, described in [VAULT.md](VAULT.md). Whatever Aether writes appears in Obsidian,
  and an edit made in Obsidian reaches the open page through a file watcher and a server-sent event.
- **The agent is the locally installed Claude Code** ([ADR 0002](adr/0002-claude-code-as-the-engine.md)). The server runs
  `claude -p` with the user's subscription login instead of calling an API with a key. That is the supported way to spend
  a subscription from a local program, and it gives the agent file tools and web search without any extra integration.
- **The server binds to loopback only** and rejects any request whose `Host` or `Origin` is not `localhost`, which closes
  the door on other websites and on DNS rebinding. There is no login because there is one user and one machine.
- **Few moving parts** ([ADR 0005](adr/0005-few-connections-no-vector-search.md)). No MCP servers are wired in yet and
  there is no vector index: the agent finds notes with text search.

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
| **Read-only** | Opportunity searches, travel queries, morning brief, the Plan of the day | Read, Glob, Grep, WebSearch, WebFetch | Nothing |

```mermaid
flowchart TD
    job["A job for the agent"] --> present{"Is the user present and asking for it?"}
    present -- "yes: chat, dossier on demand" --> chat["Chat mode: may write anywhere in the vault"]
    present -- "no: a routine" --> needs{"Does the job have to write a note itself?"}
    present -- "yes, but the result is data: search, travel query" --> ro
    needs -- "yes: dossier routine" --> unattended["Unattended mode: may write only Aether/ and Dossier.md"]
    needs -- "no: brief, searches" --> ro["Read-only mode: no Edit, no Write"]

    ro --> returns["Agent returns a JSON block"]
    returns --> validate["Server validates, dedupes, drops malformed items"]
    validate --> write["Server writes the note"]

    unattended --> change{"Wants to change one of the user's notes?"}
    change -- "cannot: denied by the allow-list" --> proposal["Becomes a Proposal the user accepts or rejects"]
```

- **Read-only jobs return data, and the server writes.** A search or a travel query ends with a JSON block. The server
  checks every item (a link must be a link, a price must be a number, a fit must be one of three values), removes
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
    Running --> Logged: result is ok or error
    Running --> Silent: nothing to do
    Running --> Idle: could not take the lock, retry next minute
    Logged --> Idle: last run saved, entry added to the log
    Silent --> Idle: last run saved, no log entry
```

| Routine | Default time | Mode | What it does |
| --- | --- | --- | --- |
| `searches` | 07:30 | Read-only | Runs each saved Search and marks new Opportunities |
| `dossier` | 07:45 | Unattended | Refreshes the Dossier of Processes with a Step dated today or in the next 2 days |
| `brief` | 08:00 | Read-only | Writes the morning brief, opens the day's Conversation with it, may leave up to 2 Proposals; then drafts today's Plan if there is none |

- **Order matters.** Routines are checked in a fixed order, one per tick, so the brief runs last and can report what the
  other two found.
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
    SEARCH ||--o{ OPPORTUNITY : finds
    OPPORTUNITY ||--o| PROCESS : "may become"
    QUERY ||--o{ REFERENCE : collects
    QUERY ||--o{ COST_PART : "estimates, per destination"
    ROUTE }o--|| PREFERENCES : "defaults from"
    QUERY }o--|| PREFERENCES : "defaults from"
    SEARCH }o--|| PREFERENCES : "defaults from"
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
    OPPORTUNITY {
        string link
        string pay
        string fit "high, medium, low"
        string reason
        string missing
        string state
    }
    REFERENCE {
        number price
        string currency
        string source
        string seenOn "date of the page, not of the query"
    }
    ROUTE {
        string origin
        string destination
        string cap
        string state "active or paused"
    }
    SKILL {
        string description "when to use"
        string instructions
    }
```

- **A layer is a view, not a thing.** The 30 most recently modified notes are layers; the rest are the base of the prism.
  Notes that are the agent's bookkeeping (conversations, search results, the log) are never layers, or the prism would
  fill with machine output instead of ideas.
- **A Reference carries its own date.** A flight price read on a public page is stored with the page it came from and the
  date that page showed, because it is not a current price and must never look like one
  ([ADR 0006](adr/0006-opportunities-and-travel-without-connections.md)).
- **A skill is a file** ([ADR 0004](adr/0004-a-skill-is-a-file-not-an-agent.md)). The server lists the skills in the
  system prompt; the agent reads the file when a request matches. A use is recorded when the server sees that read in
  the tool stream, along with the notes touched in the same job. Clicking a skill on the home screen lights those notes.

## 6. Lifecycle of an Opportunity

```mermaid
stateDiagram-v2
    state "new" as New
    state "seen" as Seen
    state "saved" as Saved
    state "process" as Proc
    state "discarded" as Gone

    [*] --> New: a search run finds it
    New --> Seen: the user opens it
    New --> Seen: the next run brings newer ones
    Seen --> Saved: Save
    Saved --> Seen: Save again to undo
    New --> Proc: Turn into a Process
    Seen --> Proc: Turn into a Process
    Saved --> Proc: Turn into a Process
    New --> Gone: Discard
    Seen --> Gone: Discard
    Saved --> Gone: Discard
    Proc --> [*]: continues in Interviews
    Gone --> [*]: its link is remembered and never listed again
```

- **Deduplication is by normalized link** (host and path, without tracking parameters) and by title plus company, across
  everything already listed and everything discarded. The agent is also told what to skip, but the server enforces it.
- **Fit has three levels and a written reason**, not a percentage. A number would look precise without being measurable;
  a sentence can be checked. An Opportunity with no stated pay is capped at medium.
- **Only `new` Opportunities with high or medium fit raise a Notice**, once. That is what the red dot on the menu counts.
- **Turning one into a Process** copies company, role, currency, mode and link into the Interviews screen. Nothing is ever
  sent to the employer: the flow is read-only by construction.

## 7. Code map

| Path | Responsibility |
| --- | --- |
| `server/server.ts` | HTTP routing, static files, origin check, file watcher and SSE |
| `server/vault.ts` | Scans the vault, parses front matter, decides layers, important notes and projects |
| `server/agent.ts` | Spawns Claude Code, the three permission modes, stream translation, the job lock, conversations |
| `server/cards.ts` | The card format: parsing and writing `### Title` / `- field: value` notes, link normalization |
| `server/career.ts` | Processes, Steps, the dossier prompt |
| `server/opportunities.ts` | Searches, validation and deduplication of what the agent returns |
| `server/travel.ts` | Queries, References, the researched parts of a Trip cost, Routes, the Google Flights link builder |
| `server/preferences.ts` | The Preferences note |
| `server/planner.ts` | Tasks scanned from checkbox lines, one-line rewrites, the day and week notes of the Planner (Blocks, focus time, Goals), the Plan prompt and the check of what the agent returns |
| `server/weather.ts` | The hourly forecast from Open-Meteo, by coordinates or city name, cached in memory |
| `server/routines.ts` | The scheduler, the three routines, the log, Proposals, Notices |
| `server/skills.ts` | Skill files, the use log, the list of Connections |
| `server/i18n.ts` | Server-side strings in English and Portuguese |
| `app/assets/prism.js` | The prism: Three.js, orthographic isometric camera, wave shader, glow on a second canvas |
| `app/assets/app.js` | The home screen |
| `app/assets/planner.js` | The Planner screen: Schedule (day and week), Tasks, Goals, Progress, the Timer (kept in the browser) and the Routines sheet |
| `app/assets/weather.js` | The weather strip: a Canvas 2D mesh whose height follows temperature, rain or wind and whose motion follows the sky |
| `app/assets/map.js` | The Travel map: Canvas 2D land mesh (d3-geo projection of Natural Earth), SVG route, plane and labels of the selected Reference |
| `app/assets/*.js` | One module per screen, plus the shared menu, i18n, Markdown renderer and stream reader |
| `scripts/migrate-vault.ts` | One-off migration of a vault from the Portuguese structure to the English one |
| `deploy/aether.service` | systemd user unit that starts the server at login |

## 8. Planning in notes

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
