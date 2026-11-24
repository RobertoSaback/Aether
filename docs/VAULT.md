# Vault layout

The vault is a folder of Markdown files, the same folder Obsidian opens. It is the only source of truth: the server keeps
no database. Default location is `~/Notas`; override with `AETHER_VAULT`.

Folder names, front-matter keys and section headings are in English. The text inside notes is in whatever language the
user and the agent write.

```
<vault>/
├── Aether/                      owned by the agent
│   ├── Settings.md              - language: en | pt
│   ├── Preferences.md           ## Work, ## Travel, ## Planner
│   ├── Planner/                 YYYY-MM-DD.md per day, YYYY-Www.md per week
│   ├── Conversations/           one note per day (never shown as a layer)
│   ├── Skills/                  one skill per file, plus Uses.md
│   ├── Routines/                Routines.md (schedule), Log.md, Brief YYYY-MM-DD.md
│   └── Proposals/               one proposal per file
├── Interviews/
│   └── <Company - Role>/        Process.md, Dossier.md
├── Opportunities/               one search per file
├── Travel/
│   ├── Routes.md
│   └── Queries/                 one query per file
├── Projects/                    notes with type: project
└── …                            everything else belongs to the user
```

## What the user can mark on any note

Front matter, between two `---` lines at the top:

| Key | Effect |
| --- | --- |
| `type: project` | The note shows up under Projects; progress is the share of `- [x]` boxes |
| `priority: high` or `priority: medium` | The note shows up under Important notes |
| `pinned: true` | Same |
| `tags: [a, b]` | A tag equal to a skill name links the note to that skill |

The title is the front-matter `title`, else the first `# heading`, else the file name.

## What becomes a layer

The 30 most recently modified notes, except: `Aether/Conversations/`, `Aether/Skills/`, `Aether/Proposals/`,
`Aether/Planner/`,
`Aether/Preferences.md`, `Aether/Settings.md`, `Aether/Routines/Routines.md`, `Aether/Routines/Log.md`, `Opportunities/`
and `Travel/`. Hidden folders (`.obsidian`, `.trash`) are ignored.

## Tasks and the Planner

A Task is a checkbox line in any note, in the Obsidian Tasks format
([ADR 0009](adr/0009-planning-lives-in-notes-in-the-obsidian-tasks-format.md)). The server never keeps a copy: it scans
the vault on every request and, to change a Task, rewrites that one line and nothing else in the note.

```
- [ ] Write the proposal (45m) #work #goal/portfolio 📅 2026-11-25 ^t-4f2a1c
- [x] Review PR (30m) 📅 2026-11-24 ✅ 2026-11-24
```

| Part | Meaning |
| --- | --- |
| `(45m)`, `(1h)`, `(1h30m)` | Estimated duration |
| `#tag` | The first tag is shown on the Task |
| `#goal/<slug>` | Links the Task to a Goal of the week (a Task under a Goal heading is linked without the tag) |
| `📅 YYYY-MM-DD` | The day the Task is for. Past and not done: overdue; nothing is moved at midnight |
| `✅ YYYY-MM-DD` | Written when the box is checked on the Planner |
| `^t-xxxxxx` | An Obsidian block id, added the first time the Task gets a Block or focus time, so both still find it after the text changes |

Checkboxes are not Tasks in `Interviews/` (they are Steps), `Opportunities/`, `Travel/` and `Aether/` outside `Aether/Planner/`.

| Note | Sections |
| --- | --- |
| `Aether/Planner/YYYY-MM-DD.md` | `## Tasks`: the Tasks added on the Planner for that day. `## Blocks`: `- 09:00-09:45 [[note#^t-id\|text]]`. `## Focus`: `- 09:02 25m [[note#^t-id\|text]]` or `free focus`, one line per stretch. `## Plan`: the Agent's draft, `- 10:00-10:30 [[note\|text]] · why`, one line per item not yet accepted |
| `Aether/Planner/YYYY-Www.md` | One `## Name #goal/<slug>` heading per Goal of that ISO week (Monday to Sunday), five at most. Tasks may be written under it |

A Goal's progress is the share of its linked Tasks that are done, wherever they are written.

## Cards

Structured data lives in readable notes as **cards**: a `### Title` followed by `- field: value` lines, grouped under a
`## Section`. The server owns the format of these notes and rewrites the whole file on every change.

| Note | Front matter | Sections and card fields |
| --- | --- | --- |
| `Interviews/<id>/Process.md` | `type: process`, `company`, `role`, `country`, `currency`, `mode`, `link`, `outcome`, `created` | `## Steps`: lines `- [x] Name · YYYY-MM-DD HH:MM`. `## Notes`: free text |
| `Opportunities/<id>.md` | `type: search`, `name`, `query`, `min`, `currency`, `mode`, `source`, `ran`, `created` | `## Opportunities`: `fit`, `reason`, `company`, `pay`, `mode`, `location`, `posted`, `sources`, `link`, `missing`, `state`, `found`. `## Discarded`: `- link \| title` |
| `Travel/Queries/<id>.md` | `type: query`, `origin`, `destinations`, `depart`, `return`, `flexible`, `passengers`, `baggage`, `stops`, `cap`, `currency`, `mode`, `created`, `ran` | `## Links`, `## Overview`: `range`, `low`, `high`, `currency`, `season`, `note`, `source`, `link`. `## References`: `destination`, `price`, `currency`, `trip`, `when`, `airline`, `stops`, `source`, `link`, `seen on`. `## Trip cost`: `destination`, `part` (`stay`/`daily`), `amount`, `currency`, `basis`, `mode`, `source`, `link`, `seen on`. `## Places`: `city`, `lat`, `lon` |
| `Travel/Routes.md` | | `## Routes`: `id`, `origin`, `destination`, `depart`, `return`, `flexible`, `cap`, `currency`, `state`, `source`, `last price`, `last notice`, `created` |
| `Aether/Preferences.md` | | `## Work`, `## Travel` and `## Planner`: one `- key: value` line per key listed in [API.md](API.md) |
| `Aether/Routines/Routines.md` | | `## Routines`: `id`, `enabled` (`yes`/`no`), `time`, `last run` |
| `Aether/Routines/Log.md` | | `## Runs`: `routine`, `start`, `duration`, `cost`, `result`, `summary`, `note` |
| `Aether/Proposals/<id>.md` | `type: proposal`, `target`, `state`, `origin`, `created` | `# Proposal: title`, `## Reason`, `## Append to the end of the note` |
| `Aether/Skills/<id>.md` | `type: skill`, `description`, `verbs`, `connections` | `# Name`, then the instructions |
| `Aether/Skills/Uses.md` | | `## Uses`: `when`, `skill`, `notes` (separated by `;`) |
| `Aether/Conversations/YYYY-MM-DD.md` | `session`, `model` | `## You · HH:MM` and `## Aether · HH:MM` blocks; `<!-- new conversation -->` starts a fresh one |
