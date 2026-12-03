# Local API

The server listens on `127.0.0.1:8731` only and rejects requests whose `Host` or `Origin` is not `localhost` / `127.0.0.1`.
Bodies are JSON. Errors are `{ "error": "message" }` with a 4xx status; `409` means the note changed while the server was
writing to it and nothing was written, so the request can simply be made again.

Long agent jobs answer with **NDJSON** (`application/x-ndjson`), one event per line:

| Event | Fields |
| --- | --- |
| `text` | `delta` (a piece of the reply) |
| `step` | `action` (`reading`, `writing`, `searching_web`, `opening`, `searching_notes`, `reading_connection`, `thinking`, `using_skill`), `note` (vault-relative id or null), `target` (search query, host name or skill id), `skill` |
| `done` | `cost` (USD-equivalent of subscription usage), `time` (`HH:MM`), plus job-specific fields |
| `error` | `text` |

## Vault and home screen

| Route | Purpose |
| --- | --- |
| `GET /api/state` | `{ vault, layers, base, important, projects, total, links, bytes, updated, agenda, skills }` |
| `POST /api/notes` | `{ title, text }` → `{ created, state }` |
| `GET /api/note?id=` | `{ id, title, text }`: one note, without its front matter, for reading on the home screen. `404` for anything that is not a Markdown file inside the vault, or that sits in a hidden folder |
| `GET /api/search?q=&limit=` | `{ results: [{ id, title, snippet }] }`, best match first. Any word of `q` is enough; accents and capitals do not matter and a word matches by its start. `limit` is 1 to 50, default 8 |
| `GET /api/events` | Server-sent events; `changed` fires when a file in the vault changes |
| `GET /api/notices` | `{ openings, proposals, routines, corrections }` (counts for the menu dots; `corrections` counts the ready Recall Corrections not opened yet; `openings` counts the ones worth a look that arrived since the list was last opened) |
| `GET /api/settings`, `PUT /api/settings` | `{ lang }`, `en` or `pt` |

- **Note**: `{ id, title, summary, modified, tags, type, priority, pinned, tasks: [done, total], links, bytes }`. `id` is the path relative to the vault. `priority` is `high`, `medium` or `""`.
- `layers` are the 30 most recently modified notes, oldest first; `base` holds the rest, newest first.
- `projects`: `[{ id, name, done, total, pct }]`. `important`: note ids. `agenda`: `[{ day, when, step, company, id }]`.
- `skills`: the three most used, `[{ id, name, verbs, uses, notes }]`.

## Chat

| Route | Purpose |
| --- | --- |
| `GET /api/conversation` | `{ messages: [{ who: "me" \| "ai", time, text }], model, models, busy }` |
| `POST /api/conversation/new` | Starts a new conversation; the previous one stays in the vault |
| `POST /api/chat` | `{ text, model, planner? }` → NDJSON. `planner: { day }` is sent by the Planner: the agent receives that day with its Tasks, Blocks, Plan and Goals, as context, and the Conversation keeps only what the user wrote |

A reply may carry a marker the page never shows: `@@said: …@@`, the user's message put into English for the saved
Conversation. An `@@travel: …@@` marker from a conversation kept before the Travel screen was removed is hidden too.

## Interviews

| Route | Purpose |
| --- | --- |
| `GET /api/processes` | `{ processes, defaults, outcomes, modes }`; `defaults` are the Step names of a new Process, which are also the headings of the Board |
| `POST /api/processes` | `{ company, role, country, currency, mode, link }` → Process |
| `DELETE /api/processes/:id` | Moves the Process's folder, with its Dossier, to `.trash/` in the vault; the Opening it came from goes back to `new` |
| `GET /api/processes/:id`, `PATCH /api/processes/:id` | Patch accepts `steps`, `notes`, `outcome`, `role`, `country`, `currency`, `mode`, `link`, `salary`, `response` (a text: added with today's date) and `responses` (the whole list, to take one out) |
| `POST /api/processes/:id/dossier` | NDJSON; the agent researches and writes `Dossier.md` |

**Process**: `{ id, company, role, country, currency, mode, link, salary, salaryFound, outcome, steps: [{ name, done, when }], current, responses: [{ when, text }], notes, created, dossier, dossierAt }`.
`salary` is one line, from the posting or typed; `salaryFound` is the typical range the Dossier gives for the role, or `""`. `mode`: `remote`, `hybrid`, `onsite` or `""`. `outcome`: `hired`, `rejected`, `withdrawn` or `""`. `when`: `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`. `current` is the index of the first step not done, or `-1`.

## Openings

| Route | Purpose |
| --- | --- |
| `GET /api/openings` | `{ watches, tags, sections, openings, hidden, waiting, viewed, sources, resume }`. `tags` are the two Tags with their settings and `days` between looks; `sections` are the keys a Tag may leave out. `openings` leaves out the new ones with a low Fit, counted in `hidden`; `waiting` counts the ones not judged yet; `resume` says whether `Openings/Resume.md` exists |
| `POST /api/openings/watches` | Also takes `tag`, and `noboard: true` for a company followed for research only. `{ company, board? }` → the same as the GET, `201`. `board` is the address of the company's job board (`https://jobs.ashbyhq.com/<name>`, `https://job-boards.greenhouse.io/<name>`, `https://jobs.lever.co/<name>`) or `service:name`; without it the server looks for a board by the company's name. The board is read at once |
| `PATCH /api/openings/watches/:company`, `DELETE …` | `{ state }` (`active` or `paused`), `{ tag }` (`primary`, `secondary` or `""`) or `{ review }` (`on`, `off`, or `""` to follow the Tag); deleting stops the reading and leaves the company's note in the vault |
| `PATCH /api/openings/:company/:id` | `{ state }`, `dismissed` or `new` |
| `POST /api/processes/link` | `{ link, track? }`: the link of a posting. On a known job board → `{ process }`, `201`. Any other page → the agent's stream, whose `done` event carries `process` (the id). `track`: a Track of Learn that becomes the Track of this Process. `400` when the link is already on the board |
| `POST /api/openings/:company/:id/apply` | The Opening becomes a Process: `{ process, …the same as the GET }`, `201` |
| `PUT /api/openings/resume` | `{ name, text }` for a `.md` or `.txt` file, `{ name, data }` (base64) for a `.pdf` → `{ reset, …the same as the GET }`. Saves `Openings/Resume.md`; `reset` is how many Openings lost their Fit to be judged again. `400` for another kind of file, a PDF with no text or a text too short |
| `PUT /api/openings/tags/:tag` | `:tag` is `primary` or `secondary`; `{ times, per, research, skip, focus }`, any of them: `times` 1 to 7, `per` `week` or `month`, `skip` a list of section keys → the same as the GET |
| `POST /api/openings/watches/:company/read` | Reads that company's board now → `{ read, fresh, failed, …the same as the GET }` |
| `POST /api/openings/watches/:company/research` | The Agent researches the company, in read-only mode; a stream of events like the Dossier's. The server writes `Openings/Research/<Company>.md` from the reply |
| `POST /api/openings/viewed` | Records that the list was opened, which clears the menu dot |

**Watch**: `{ company, source, board, state, tag, review, reviewed, read, nextRead, found, error, page, researched, nextResearch, research }`; `reviewed` says whether the Agent researches it by itself; a Watch with no board has `source` `""`; `research` is the text of its research note, or `null`. **Opening**: `{ company, id, title, location, team, remote, link, posted, salary, seen, fit, why, state, process }`; `fit` is `high`, `medium`, `low` or `""` (not judged yet).
Reading the boards and judging what is new is the `openings` Routine: `POST /api/routines/openings/run`.

## Learn

| Request | Answer |
| --- | --- |
| `GET /api/learn` | `{ tracks, jobs, skills: { lesson, video, videoSetup }, models }`; a job is an open Process, `{ id, company, role, link, track }` with the id of its track or `null`; a track is `{ id, title, source, kind, summary, created, process, course, shown, recall, sections: [{ name, weight?, cards }], resources: [{ title, url, kind, why }], path, done, total }` where `path` is the Mermaid code of its Path, a card `{ id, title, about, practice, link, after, done, stored, lesson, video }` with `after` the ids of its Prerequisites where `lesson` is when its file was written, or `null` |
| `POST /api/learn/tracks` | `{ source }`: a link, a topic or the pasted text of a posting → the new track, with no cards. `{ process }`: the track of that Process, made when there is none and switched on |
| `PATCH /api/learn/tracks/:id` | One change, `{ op, … }` → the track. `track` (`title`, `summary`, `shown`, `recall`), `section.add` (`name`, `to`), `section.change` (`section`, `name`), `section.move` (`section`, `to`), `section.remove` (`section`), `card.add` (`section`, `title`, `about`, `practice`, `link`, `to`), `card.change` (`card`, any field, `done`, `after`: ids of the same track; a loop is refused with 400), `card.move` (`card`, `section`, `to`), `card.remove` (`card`), `resource.remove` (`at`, its place in `resources`). `card.change` also takes `stored`; `card.send` (`card`, `track`, `section?`, `to?`) moves a Card to another Track with its Lesson |
| `DELETE /api/learn/tracks/:id` | Moves the track to `Learn/.trash` → `{ tracks }` |
| `POST /api/learn/tracks/:id/breakdown` | `{ source? }` → the agent's stream; read-only. `done` carries `added`, `resources` (how many were new) and `course`. With `source`, that material is added to the track |
| `POST /api/learn/tracks/:id/path` | → the agent's stream; read-only: the agent says which Cards come before which, and the server replaces the Prerequisites with that. `done` carries `arrows`. 400 while the track has no cards |
| `POST /api/learn/tracks/:id/resources` | → the agent's stream; read-only: the agent searches the web. New resources are added and a card with no link gets one; `done` carries `resources` and `links`. Nothing new is an error. 400 while the track has no cards |
| `POST /api/learn/tracks/:id/cards/:card/lesson` | `{ model? }` → the agent's stream; the agent writes `Learn/<id>/lessons/<card>/lesson.html` and nothing else |
| `GET /api/learn/tracks/:id/cards/:card/lesson` | The lesson as `text/html`, with `Content-Security-Policy: sandbox …`; 404 while there is none |
| `POST /api/learn/tracks/:id/cards/:card/video` | `{ model?, fresh? }` → the agent's stream, with `{ type: "phase", key, n, of }` at each of six steps (`script`, `voice`, `scene`, `review`, `render`, `page`); `fresh` starts over, otherwise it goes on from the files already made |
| `GET /api/learn/tracks/:id/cards/:card/<file>` | `lesson.html`, `video.html`, `video.mp4` or `poster.jpg` of the Card's folder; the pages with the `sandbox` policy, the film by `Range`; 404 for any other name |

### Recall

A mode of Learn ([ADR 0026](adr/0026-recall-agents-build-and-judge-the-server-schedules.md)). A Card is in Recall when it
is ticked as learned, or when its track has `recall` on.

| Request | Answer |
| --- | --- |
| `GET /api/learn/recall?track=` | One track, or every track switched on: `{ today, interviews, queue, weak, reported, pending, corrections, stats, tracks, voice, video, correcting }`; `interviews` lists the dated current Steps of open Processes in the next seven days that have a track here, `{ track, process, company, role, step, when }`, the nearest first; `voice` says whether a spoken answer can be turned into text here, `video` whether the video skill is set up; `corrections` lists the Questions with a Correction (a line plus `correction: { state, at, seen, error }`, `state` being `queued`, `writing`, `ready` or `error`), the ready ones not opened yet first; `correcting` is `{ skill, typical: { n, cost } | null }`. `queue` is the session of today, in order: the due Questions, the longest overdue first, then up to 5 new, at most 20. A line is `{ id, track, trackTitle, card, cardTitle, kind, question, state, due, reps, lapses, interview }`, without the Model answer; `interview` is true when its track has an interview coming, and its lines come first. `pending` lists the Cards in Recall with no Question yet, `{ track, card, title }`. `stats` is `{ streak, retention, reviewed, mastered, total, tracks: [{ id, title, average, count }] }`; `retention` is `null` before any spaced answer |
| `POST /api/learn/recall/build` | `{ track? }` → the agent's stream, read-only, for up to 6 Cards of one track: `{ type: "phase", key: "write" \| "check", n, of, cards }`, then `done` with `{ added, left }` |
| `GET /api/learn/recall/:track/:id` | The Question with its Model answer, Key points, last Feedback and the Scores of its Attempts |
| `PATCH /api/learn/recall/:track/:id` | `{ seen: true }` marks its Correction as read; `{ revive: true }` puts a Weak point back in the queue, starting over and due today; `{ report: true }` takes it out of the queue; `{ model }` replaces the Model answer and brings a reported Question back; `{ restore: true }` brings it back as it is |
| `POST /api/learn/recall/:track/:id/attempt` | `{ answer }` → the judge's stream (no tool; refused while another judge runs). `done` carries the outcome: `{ question, score, feedback, model, points, mistakes, plan: { state, interval, due, lapses }, contested, correction, variant }`; `variant` is `wanted` when this answer recovered a miss, and a queue then writes the Variant. `{ blank: true }` answers at once, with no judge, a Score of 0 |
| `POST /api/learn/recall/:track/:id/transcribe` | The recording as the body, with its `audio/*` type (WebM, Ogg, MP4, MP3 or WAV; at most 8 MB) → `{ text, language }`, turned into text on this machine with the Question as the hint; the recording is deleted. One at a time ([ADR 0027](adr/0027-a-spoken-answer-is-transcribed-on-this-machine.md)) |
| `POST /api/learn/recall/:track/:id/correction` | Asks for the Correction of the Question (only after an Attempt, only with the `lesson` skill installed) → `{ state, at, seen, error }`; it is written by a queue, one at a time when the agent is free. Asked again, it is rewritten about the last Attempt |
| `GET /api/learn/recall/:track/:id/correction` | The Correction as `text/html`, with `Content-Security-Policy: sandbox …`; 404 while it is not ready |
| `POST /api/learn/recall/:track/:id/contest` | `{ reason }` → the judge's stream once more for the last Attempt; the outcome replaces it. A second contest is refused |

**Feedback**: `{ score, points: [{ got, note }], wrong, good, missing, change, better, about }`; `points` follows the
Key points of the Question in order, `got` from 0 to the point's weight. The server adds the Score up: the sum of
`got`, minus 5 to 15 for each wrong statement (40 at most), between 0 and 100.

## Preferences

`GET /api/preferences`, `PUT /api/preferences` → `{ values: { work, planner }, fields: { work: [...keys], planner: [...keys] } }`. A `##` section of the note that is neither of these is kept as it is on save.

- `work` keys: `skills`, `seniority`, `kind`, `min_hourly`, `min_monthly`, `currency`, `mode`, `countries`, `languages`, `avoid`.

## Planner

Every route that changes something answers with the whole Planner again, for the day given in `?day=YYYY-MM-DD` (default today).

| Route | Purpose |
| --- | --- |
| `GET /api/planner?day=` | `{ today, day, week, tasks: { day, week, nodate }, blocks, plan, appointments, goals, carry, maxGoals, progress, prefs }`. An appointment is `{ kind, day, start, minutes, title, sub, id }` with `kind` `step` (an interview Step), `event` (copied from Google Calendar; `start` empty when it lasts all day) or `routine` |
| `POST /api/planner/tasks` | `{ text, day, minutes }`: a new Task in that day's note |
| `PATCH /api/planner/tasks` | A Task reference plus any of `done`, `due`, `minutes`, `goal` |
| `POST /api/planner/blocks` | A Task reference plus `{ day, start, minutes }` |
| `PATCH /api/planner/blocks/:id` | `{ start, day, minutes }` |
| `DELETE /api/planner/blocks/:id` | Removes the Block; the Task stays |
| `POST /api/planner/focus` | `{ minutes }` and optionally a Task reference: focus time done today |
| `POST /api/planner/goals` | `{ name, day }`, plus `slug` to bring over a Goal of the week before |
| `POST /api/planner/plan` | `{ lat, lon }` or `{ city }` for the weather. NDJSON stream: the Agent drafts the day read-only; the server checks the draft and writes it. `done` carries `{ planned, note }` |
| `POST /api/planner/plan/accept` | `{ id }` or `{ all: true }`: the item becomes a Block and leaves the draft |
| `POST /api/planner/plan/decline` | `{ id }`: the item leaves the draft |
| `GET /api/planner/weather?lat=&lon=` or `?city=` | `{ city, lat, lon, now, days }` from Open-Meteo, kept for 20 minutes |

**Task**: `{ note, line, raw, title, text, done, due, minutes, tag, id, goal, late }`. `note`, `line` and `raw` are the **Task reference**: where the line is written. The server finds it by number and, if the note changed meanwhile, by its text; if it is gone, the answer is an error and the page reloads. `late`: days overdue.
**Block**: `{ id, day, start, minutes, title, done, goal, task }`. `id` is `day@start@taskId`. Past days are read only.
**Appointment** (read only): `{ kind, day, start, minutes, title, sub, id }`. `kind`: `step` (an interview Step with a date) or `routine` (every day, at its time).
**Plan item**: `{ id, start, minutes, text, why, task }`. An item whose Task was finished, removed or given a Block that day drops out by itself. A new draft replaces the items not yet accepted; times that overlap a Block or a Step, or fall outside the day, are discarded by the server.
**Goal**: `{ name, slug, done, total }`. `carry` lists last week's unfinished Goals that were not brought over.
**Progress**: `{ days: [{ day, done, planned }], focus, done, total }`. A day's Tasks are the ones dated, blocked or completed on it, plus the overdue ones on today. `focus` is in minutes.
**Weather day**: `{ code, max, min, hours: [{ temp, rain, wind, code }] }` (24 hours; °C, chance of rain in %, km/h, WMO weather code). Only coordinates rounded to two decimals, or a city name, leave the machine.

## Routines and proposals

The Routines have no screen of their own any more: `/routines` redirects to `/planner?routines=1`, which opens them on a sheet over the Schedule.

| Route | Purpose |
| --- | --- |
| `GET /api/routines` | `{ running, routines, log, proposals }` |
| `PATCH /api/routines/:id` | `{ enabled, time, every }`; `every` is the number of days between runs, 1 to 14 |
| `POST /api/routines/:id/run` | Starts it in the background, `202` |
| `POST /api/proposals/:id` | `{ action: "accept" \| "reject" }` |

- Routine ids: `calendar`, `dossier`, `brief`.
- **Routine**: `{ id, time, enabled, lastRun, ranToday, next }`, where `next` is `today`, `tomorrow`, `now` or `off`.
- **Log entry**: `{ routine, start, duration, cost, result, summary, note }`. `result`: `ok`, `error`, `nothing`.
- **Proposal**: `{ id, title, target, reason, text, state, created, origin }`. `state`: `pending`, `accepted`, `rejected`.

## Skills

| Route | Purpose |
| --- | --- |
| `GET /api/skills` | `{ skills, connections, uses, routines }`; a skill carries `routine`, the Routine it guides or `""`; a connection is `{ id, state }` with `state` `on` (connected in the account and listed by a skill), `ready` (connected, not listed) or `off` |
| `POST /api/connections/check` | Asks the CLI again which connectors the account has → `{ connections }` |
| `POST /api/skills` | `{ name, description }` → `{ id }` |
| `PUT /api/skills/:id` | `{ description, verbs, connections, instructions }` |

**Skill**: `{ id, name, description, verbs, connections, instructions, uses, lastUse, notes }`.
**Connection**: `{ id, state }` with ids `google-calendar`, `gmail`, `firecrawl`; `state` is `off` for all of them today.
**Use**: `{ when, skill, notes }`.
