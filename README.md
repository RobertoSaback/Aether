# Aether

Aether is a personal assistant that runs entirely on your own computer: a dashboard over a folder of Markdown notes, with
an agent that reads them, writes to them, searches the web and works on a schedule. The notes are an Obsidian vault, and
the agent is the Claude Code CLI you already have installed.

![The home screen: calendar, important notes and projects on the left, the prism of notes in the center, skills, the note list and the chat on the right](docs/img/home.png)

## Why it is interesting

- **The vault is the only database.** Interview processes, saved job searches, flight queries, the routine log and the
  agent's own skills are all readable Markdown notes. Everything Aether writes shows up in Obsidian, and an edit made in
  Obsidian reaches the open page within a second. Nothing is lost if Aether is deleted.
  ([ADR 0001](docs/adr/0001-vault-as-the-source-of-truth.md))
- **The agent is a local CLI on a subscription, not an API key.** The server spawns `claude -p` for each job and
  translates its `stream-json` output into a four-event stream for the browser. That gives the agent file tools and web
  search with no integration code, and it runs on the Claude subscription the user already pays for.
  ([ADR 0002](docs/adr/0002-claude-code-as-the-engine.md))
- **Three permission modes, enforced by allow-lists rather than by the prompt.** In chat the agent may edit the vault.
  Unattended, it may write only to its own folders, and anything it wants to change in the user's notes becomes a
  proposal to accept or reject. For searches it gets no write tools at all: it returns data and the server validates and
  writes. Each mode was tested by asking the agent to break it.
  ([ADR 0003](docs/adr/0003-unattended-agent-writes-only-its-own-files.md))
- **It says what it does not know.** Without a live price source, flight prices are shown in "reference mode": each
  figure carries the page it was read on and that page's date, next to a ready-made Google Flights link for the real
  price. Job listings mark every field the agent could not confirm.
  ([ADR 0006](docs/adr/0006-opportunities-and-travel-without-connections.md))
- **The prism shows the knowledge base and the agent's attention.** Each of the 30 most recent notes is a layer of a
  wireframe prism drawn in Three.js. While the agent answers, the whole prism pulses, and the layers of the notes it is
  reading light up as it reads them, because the server watches the CLI's tool calls.

## Tour

### Chat with the notes

![The prism pulsing while the agent answers, with the layers of the notes it read lit](docs/img/home-speaking.png)

Ask a question and the agent searches the vault, reads what matters, and answers with clickable note names. It can create
and edit notes when asked. Each day's conversation is saved as a note, and the agent resumes it.

### Interviews

![An interview process: steps as layers of a prism, the current one glowing, and the dossier on the right](docs/img/interviews.png)

Each application is a process with ordered steps, dates and an outcome. One button sends the agent to research the
company and write a dossier: what the company does, recent articles, a salary range with sources, likely questions for
the current step, and questions to ask. Steps with a date appear on the home calendar.

### Opportunities

![A saved search with opportunities ranked by fit, and one opened with its reason and missing data](docs/img/opportunities.png)

A saved search holds what you are looking for. The agent returns up to 8 opportunities ranked by fit in three levels,
each with the reason written out, without duplicates, and with missing data flagged. Each one can be saved, discarded for
good, or turned into an interview process. Nothing is ever sent to an employer.

### Travel

![A flight query in reference mode: the route of the selected reference on a world map, the references below it, the ticket and the trip cost](docs/img/travel.png)

A query builds the Google Flights link for your trip and collects reference prices from public pages. Selecting a
reference draws its route on the map and estimates the whole trip: flight, stay and day to day, each part with its own
source ([ADR 0008](docs/adr/0008-trip-cost-in-parts-each-with-its-own-source.md)). A route stores a trip and a price cap
to watch. Until a price source is connected, everything on this screen is labelled as a reference.

### Planner

![The planner screen: the timer, the week goals, the schedule of the day under a weather strip, the progress of the week and the tasks](docs/img/planner.png)

Tasks are the checkbox lines already in your notes, in the Obsidian Tasks format: `- [ ] Write the proposal (45m) 📅 2026-11-25`
([ADR 0009](docs/adr/0009-planning-lives-in-notes-in-the-obsidian-tasks-format.md)). Drag a task onto the day to reserve
a block of time, link it to a goal of the week, and run the timer on it; the minutes done are written to the day's note.
The weather strip shows the day's temperature, chance of rain or wind for the detected city (or the one you choose), from
Open-Meteo. On request, and every morning with the brief, the agent drafts a plan of the day from your open tasks, the
goals, what is already scheduled and the weather; nothing changes until you accept an item, which then becomes a block.
The chat on this screen knows the day you are looking at and can change tasks and blocks for you.

**Routines** live on a sheet of this screen. Three run every morning, in order: saved searches, dossier refresh for
processes with a step in the next two days, and a morning brief that opens the day's conversation. The sheet shows what
ran, the result and what it used. A routine missed while the computer was off runs once at startup.

### Skills

![The skills screen: skill files on the left, the instructions editor in the center, connections and recent uses on the right](docs/img/skills.png)

A skill is a file of instructions in the vault. The agent gets the list and reads the file when a request matches. Each
use is recorded with the notes touched, and clicking a skill on the home screen lights those notes in the prism.

## Architecture

```mermaid
flowchart LR
    pages["Browser: six static pages"]
    server["Bun server on 127.0.0.1"]
    claude["Claude Code CLI"]
    vault[("Vault: Markdown files")]
    obsidian["Obsidian"]
    web["Public web"]

    pages -- "JSON, NDJSON, SSE" --> server
    server -- "reads and writes" --> vault
    server -- "spawns per job, with a tool allow-list" --> claude
    claude -- "reads, writes where allowed" --> vault
    claude --> web
    obsidian -- "edits the same files" --> vault
    vault -. "file watcher" .-> server
```

No database, no build step, no framework, no cloud component. The server has no dependencies beyond the Bun runtime; the
pages are plain HTML, CSS and ES modules.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the full picture: a sequence diagram of one chat message, the permission
modes, the scheduler's state machine, the data model and the lifecycle of an opportunity. The decisions are recorded in
[docs/adr/](docs/adr), the vocabulary in [GLOSSARY.md](GLOSSARY.md), the routes in [docs/API.md](docs/API.md) and the file
formats in [docs/VAULT.md](docs/VAULT.md).

## Quick start

You need [Bun](https://bun.sh), [Claude Code](https://claude.com/claude-code) logged in with a Claude subscription, and a
folder of Markdown notes.

```bash
git clone https://github.com/RobertoSaback/Aether.git
cd Aether
AETHER_VAULT=demo/vault AETHER_NO_ROUTINES=1 bun server/server.ts
```

That starts Aether on the demo vault shipped in this repository, with the scheduler off. The notes, the dossier, the
opportunities and the flight references in it were produced by real agent runs. To use your own notes, point
`AETHER_VAULT` at any folder of Markdown files (the default is `~/Notas`) and drop `AETHER_NO_ROUTINES`.

Open http://localhost:8731. The first load needs internet access for Three.js and the fonts.

To start the server at login on Linux:

```bash
cp deploy/aether.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now aether.service
```

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `AETHER_VAULT` | `~/Notas` | The folder of notes |
| `AETHER_PORT` | `8731` | Port on `127.0.0.1` |
| `AETHER_CLAUDE` | `claude` | Path to the Claude Code CLI |
| `AETHER_NO_ROUTINES` | unset | Set to any value to start without the scheduler |

`ANTHROPIC_API_KEY` is removed from the environment before the CLI is started, so usage always goes to the subscription
and is never billed per token.

## What was measured

Each figure is from a single run with Claude Sonnet during development, so treat them as orders of magnitude. "Usage" is
the cost the CLI reports for the job: what it would cost at API prices. On a subscription it is not a charge; it draws on
the plan's usage limit.

| Job | Duration | Usage (USD-equivalent) |
| --- | --- | --- |
| A chat question answered from the notes | not timed | 0.02 to 0.06 |
| Morning brief (the server gathers the facts first) | 5 s | 0.02 |
| Flight query, 2 destinations, 6 references returned | 36 s | 0.11 |
| Opportunity search, 2 results returned | 39 s | 0.13 |
| Interview dossier, written to the vault | 41 s and 48 s | 0.15 |

The dossier figure is why the dossier routine only runs in the two days before a dated interview step instead of daily.

## Limitations

- **No connections are wired in.** There is no calendar, no e-mail, no Upwork and no live flight prices. Those are designed
  for and listed on the Skills screen as "off"; see the [roadmap](ROADMAP.md).
- **Web-only job search is thin.** Job sites block automated reading. A real search returned 2 listings, and the agent
  could not open either to confirm the details. The screen says so.
- **Flight prices are references, not quotes.** In one test the cheapest reference was R$ 3,533 while the live Google
  Flights page showed R$ 4,623 for the requested dates.
- **Tested through the API and headless screenshots.** The agent jobs, the scheduler and the permission modes were
  exercised for real against a test vault. The screens were checked with headless Chrome captures; forms and buttons were
  not clicked by a person in a browser during development.
- **Linux only so far**, single user, and the agent only works while the computer is on and the Claude login is valid.
- **No note reader.** Clicking a note selects its layer; to read it, use Obsidian or ask the agent.

## Repository

| Path | Contents |
| --- | --- |
| `server/` | The local server: routing, the vault, the agent, and one module per feature |
| `app/` | The six pages and their modules; `assets/prism.js` is the prism |
| `scripts/` | One-off vault migration from the Portuguese structure to the English one |
| `deploy/` | The systemd user unit |
| `docs/` | Architecture, API, vault layout, decision records, and the [record of the build](docs/process) |
| `design/` | The brief and the generated images and videos the first screen was built from |
| `Assets/` | The two original references: a hand sketch and a diagram |

The project was designed and built in conversation with Claude Code, phase by phase, with each phase approved before the
next. [ROADMAP.md](ROADMAP.md) lists what is built, what was confirmed by testing and what is next.
