# Vault layout

The vault is a folder of Markdown files, the same folder Obsidian opens. It is the only source of truth: the server keeps
no database. Default location is `~/Notas`; override with `AETHER_VAULT`.

Folder names, front-matter keys and section headings are in English. The text inside notes is in whatever language the
user and the agent write.

```
<vault>/
├── Aether/                      owned by the agent
│   ├── Settings.md              - language: en | pt
│   ├── Preferences.md           ## Work, ## Travel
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
`Aether/Preferences.md`, `Aether/Settings.md`, `Aether/Routines/Routines.md`, `Aether/Routines/Log.md`, `Opportunities/`
and `Travel/`. Hidden folders (`.obsidian`, `.trash`) are ignored.

## Cards

Structured data lives in readable notes as **cards**: a `### Title` followed by `- field: value` lines, grouped under a
`## Section`. The server owns the format of these notes and rewrites the whole file on every change.

| Note | Front matter | Sections and card fields |
| --- | --- | --- |
| `Interviews/<id>/Process.md` | `type: process`, `company`, `role`, `country`, `currency`, `mode`, `link`, `outcome`, `created` | `## Steps`: lines `- [x] Name · YYYY-MM-DD HH:MM`. `## Notes`: free text |
| `Opportunities/<id>.md` | `type: search`, `name`, `query`, `min`, `currency`, `mode`, `source`, `ran`, `created` | `## Opportunities`: `fit`, `reason`, `company`, `pay`, `mode`, `location`, `posted`, `sources`, `link`, `missing`, `state`, `found`. `## Discarded`: `- link \| title` |
| `Travel/Queries/<id>.md` | `type: query`, `origin`, `destinations`, `depart`, `return`, `flexible`, `passengers`, `baggage`, `stops`, `cap`, `currency`, `mode`, `created`, `ran` | `## Links`, `## Overview`: `range`, `low`, `high`, `currency`, `season`, `note`, `source`, `link`. `## References`: `destination`, `price`, `currency`, `trip`, `when`, `airline`, `stops`, `source`, `link`, `seen on`. `## Trip cost`: `destination`, `part` (`stay`/`daily`), `amount`, `currency`, `basis`, `mode`, `source`, `link`, `seen on`. `## Places`: `city`, `lat`, `lon` |
| `Travel/Routes.md` | | `## Routes`: `id`, `origin`, `destination`, `depart`, `return`, `flexible`, `cap`, `currency`, `state`, `source`, `last price`, `last notice`, `created` |
| `Aether/Preferences.md` | | `## Work` and `## Travel`: one `- key: value` line per key listed in [API.md](API.md) |
| `Aether/Routines/Routines.md` | | `## Routines`: `id`, `enabled` (`yes`/`no`), `time`, `last run` |
| `Aether/Routines/Log.md` | | `## Runs`: `routine`, `start`, `duration`, `cost`, `result`, `summary`, `note` |
| `Aether/Proposals/<id>.md` | `type: proposal`, `target`, `state`, `origin`, `created` | `# Proposal: title`, `## Reason`, `## Append to the end of the note` |
| `Aether/Skills/<id>.md` | `type: skill`, `description`, `verbs`, `connections` | `# Name`, then the instructions |
| `Aether/Skills/Uses.md` | | `## Uses`: `when`, `skill`, `notes` (separated by `;`) |
| `Aether/Conversations/YYYY-MM-DD.md` | `session`, `model` | `## You · HH:MM` and `## Aether · HH:MM` blocks; `<!-- new conversation -->` starts a fresh one |
