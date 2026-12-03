# Vault layout

The vault is a folder of Markdown files, the same folder Obsidian opens. It is the only source of truth: the server keeps
no database. Default location is `~/Notas`; override with `AETHER_VAULT`.

Folder names, front-matter keys and section headings are in English. The text inside notes is in whatever language the
user and the agent write.

```
<vault>/
├── Aether/                      owned by the agent
│   ├── Settings.md              - language: en | pt
│   ├── Preferences.md           ## Work, ## Planner
│   ├── Planner/                 YYYY-MM-DD.md per day, YYYY-Www.md per week
│   ├── Conversations/           one note per day (never shown as a layer)
│   ├── Skills/                  one skill per file, plus Uses.md
│   ├── Routines/                Routines.md (schedule), Log.md, Brief YYYY-MM-DD.md
│   ├── Usage/                   YYYY-MM.md: one table row for every run of the agent
│   └── Proposals/               one proposal per file
├── Interviews/
│   └── <Company - Role>/        Process.md, Dossier.md
├── Openings/                    Watches.md, Resume.md, one <Company>.md per Watch, Research/<Company>.md
├── Projects/                    notes with type: project
└── …                            everything else belongs to the user
```

## Learn

`Learn/<track>/Track.md` is one study Track. The header holds `type: track`, `source` (the link or the topic),
`created`, `process` (the folder of the Process it was started from, when there is one), `material: course` when it was made from a Course, `shown: no` while its switch is off and `recall: all` when every Card of it is in Recall. The first heading is its title and the line under it its summary. Each `## Section` holds Cards, after an optional `Weight: 30%` line (its share of a Course's exam):
`### Concept` followed by `- id`, `- about`, `- practice`, `- link` (optional), `- after` (the ids of its Prerequisites, separated by commas: Cards of the same Track; one that would close a loop or names a Card that is gone is dropped when the note is read), `- done: yes | no` and `- stored: yes` while the Card is put away. A Card written
by hand needs only its heading: the id comes from the title until the server next writes the note.

Two headings belong to the server and are never Sections. `## Resources` lists what is worth reading, one line each:
`- [Title](https://…) · kind · why` (or `- Title · kind · why` for a book with no page), where the kind is `guide`,
`book`, `article`, `course`, `practice`, `video` or `docs`. `## Path` is a `mermaid` block written from the
Prerequisites each time the note is written, so Obsidian draws the same Path; an edit made to it is lost
([ADR 0028](adr/0028-the-path-is-drawn-by-a-vendored-copy-of-mermaid.md)).

`Learn/<track>/Posting.md` keeps a posting that was pasted as text. `Learn/<track>/lessons/<card id>/lesson.html` is
the Lesson of a Card, written by the agent; it is not a Note and is not committed. `Learn/.trash/` receives what the
screen deletes. Nothing under `Learn/` is a layer, and its checkboxes are not Tasks.
A video leaves its own files in the same folder: `video.mp4`, `poster.jpg`, `video.html`, and what they were made
from (`script.json`, `scenes.tsx`, `page.json`, `audio.mp3`, `words.json`, `anchors.json`).

`Learn/<track>/recall/<id>.md` is one Recall Question ([ADR 0026](adr/0026-recall-agents-build-and-judge-the-server-schedules.md)).
The header holds `type: question`, `card` (the id of its Card), `kind` (`explain`, `apply` or `variant`), `from`
(on a Variant: the Question it was made from), `variant` (`wanted` once a miss was recovered, then `made` or `error`), where it
stands in the schedule (`state`: `new`, `learning`, `review`, `weak` or `reported`; `due`, `interval` in days, `ease`,
`reps`, `lapses`), `last` (the last Score) and `created`. The heading is the Question. Then `## Model answer` (free
text, which the user may edit), `## Key points` (lines `- 40 · the point`, weights adding up to 100), `## Common
mistakes`, `## Attempts` (one card per Attempt, titled with its time: `score`, `prior` (where the Question stood
before it), `contested: yes` when judged again, `answer` in English) and `## Last feedback` (`score`, `point N:
got/weight · note`, `good`, `missing`, `change`, `about`, `better`, `wrong`). A Question with a Correction also
holds `correction` (`queued`, `writing`, `ready` or `error`), `correction_at`, `correction_seen: no` while a ready one
was not opened, and `correction_error`. The Correction itself is `Learn/<track>/lessons/<card>/corrections/<id>.html`,
written by the agent; like a Lesson it is not a Note and is not committed. The Questions of a Card follow it to
another track and go to `Learn/.trash` with it. Writing an Attempt is a change made on a screen: it is committed with
the next job's "changes outside the agent", never as a job of its own.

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
`Aether/Preferences.md`, `Aether/Settings.md`, `Aether/Routines/Routines.md`, `Aether/Routines/Log.md`, `Opportunities/` and `Travel/` (left by screens that were removed)
and `Openings/`. Hidden folders (`.obsidian`, `.trash`) are ignored.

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

Checkboxes are not Tasks in `Interviews/` (they are Steps), `Opportunities/`, `Openings/`, `Travel/` and `Aether/` outside `Aether/Planner/`.

| Note | Sections |
| --- | --- |
| `Aether/Planner/YYYY-MM-DD.md` | `## Tasks`: the Tasks added on the Planner for that day. `## Blocks`: `- 09:00-09:45 [[note#^t-id\|text]]`. `## Focus`: `- 09:02 25m [[note#^t-id\|text]]` or `free focus`, one line per stretch. `## Plan`: the Agent's draft, `- 10:00-10:30 [[note\|text]] · why`, one line per item not yet accepted |
| `Aether/Planner/Calendar.md` | `- synced: <ISO time>`, then `## Events`: `- 2026-11-25 09:00-10:00 Title · Calendar` or `- 2026-11-26 all day Title · Calendar`. Rewritten on each sync of Google Calendar; never a source of Tasks |
| `Aether/Planner/YYYY-Www.md` | One `## Name #goal/<slug>` heading per Goal of that ISO week (Monday to Sunday), five at most. Tasks may be written under it |

A Goal's progress is the share of its linked Tasks that are done, wherever they are written.

## Cards

Structured data lives in readable notes as **cards**: a `### Title` followed by `- field: value` lines, grouped under a
`## Section`. The server owns the format of these notes and rewrites the whole file on every change.

| Note | Front matter | Sections and card fields |
| --- | --- | --- |
| `Interviews/<id>/Process.md` | `type: process`, `company`, `role`, `country`, `currency`, `mode`, `link`, `salary`, `outcome`, `created` | `## Steps`: lines `- [x] Name · YYYY-MM-DD HH:MM`; a new Process starts with `Applied`, `Screening`, `Technical`, `Code review`, `Final`, `Offer`. `## Responses`: lines `- YYYY-MM-DD · text`, newest first. `## Notes`: free text |
| `Openings/Watches.md` | | A line `- viewed: <ISO time>` (when the list was last opened), then `## Watches`: one card per company, `source` (`greenhouse`, `ashby`, `lever`), `board` (its name on that service), `state` (`active`/`paused`), `read`, `found`, `error`. A Watch may also have `tag` (`primary` or `secondary`), `review` (`on` or `off`, when it goes against its Tag) and `researched`; one followed for research only has no `source` or `board`. Then `## Tags`: a card for each Tag with `times`, `per` (`week`, `month`), `research` (`yes`/`no`), `leave out` and `focus` |
| `Openings/Research/<Company>.md` | `type: research`, `company`, `tags: [career]` | `# Research <Company>` and what the Agent found, in `##` sections. Written by the server from the Agent's reply |
| `Openings/<Company>.md` | `type: openings`, `company` | `## Openings`: one card per posting on the board, titled with the role: `id`, `location`, `team`, `remote` (`yes`/`no`), `link`, `posted`, `salary` (when the board publishes it), `seen`, `fit` (`high`/`medium`/`low`, empty until judged), `why`, `state` (`new`/`dismissed`/`applied`), `process`. Rewritten at each reading of the board: a posting that left it goes, unless the user applied |
| `Openings/Resume.md` | `tags: [career]` | `# Résumé` and the text of the résumé the Fit is judged against. Written when a file is dropped on the Interviews screen (a PDF goes through `pdftotext`), or by hand |
| `Aether/Preferences.md` | | `## Work` and `## Planner`: one `- key: value` line per key listed in [API.md](API.md). Any other `##` section (`## Travel` in an older vault) is kept as it is |
| `Aether/Routines/Routines.md` | | `## Routines`: `id`, `enabled` (`yes`/`no`), `time`, `every` (days between runs), `last run` |
| `Aether/Routines/Log.md` | | `## Runs`: `routine`, `start`, `duration`, `cost`, `result`, `summary`, `note` |
| `Aether/Proposals/<id>.md` | `type: proposal`, `target`, `state`, `origin`, `created` | `# Proposal: title`, `## Reason`, `## Append to the end of the note` |
| `Aether/Skills/<id>.md` | `type: skill`, `description`, `verbs`, `connections`, `routine` (optional: the Routine this Skill guides, `openings` or `dossier`) | `# Name`, then the instructions |
| `Aether/Skills/Uses.md` | | `## Uses`: `when`, `skill`, `notes` (separated by `;`) |
| `Aether/Conversations/YYYY-MM-DD.md` | `session`, `model` | `## You · HH:MM` and `## Aether · HH:MM` blocks; `<!-- new conversation -->` starts a fresh one |

## Usage

`Aether/Usage/2026-11.md` is a Markdown table the server appends to after every run of the agent:

```
| when | kind | mode | model | seconds | cost | result |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-25 08:00 | brief | read-only | sonnet | 5.2 | 0.0210 | ok |
| 2026-11-25 09:14 | chat | chat | opus | 18.7 | 0.0630 | ok |
```

`kind` is `chat`, `dossier`, `plan`, `brief`, `calendar`, `openings`, `research`, `posting`, `breakdown`, `lesson`, `video`, `questions`, `grade`, `correction` or `variant` (`travel` and `cost` in older notes). `mode` is the permission mode (`judge` for a Recall score). `result` is
`ok`, `error` or `stopped`. The cost is what the CLI reports: the USD-equivalent of subscription usage, not a charge.
`bun scripts/usage.ts` sums the table up.

## History

If the vault is a Git repository, Aether commits the notes around every job of the agent
([ADR 0014](adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md)). It adds no file of its own to the
vault for this: only `.git`, which you create. Files that are not notes are never committed.
