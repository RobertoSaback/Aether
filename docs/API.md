# Local API

The server listens on `127.0.0.1:8731` only and rejects requests whose `Host` or `Origin` is not `localhost` / `127.0.0.1`.
Bodies are JSON. Errors are `{ "error": "message" }` with a 4xx status.

Long agent jobs answer with **NDJSON** (`application/x-ndjson`), one event per line:

| Event | Fields |
| --- | --- |
| `text` | `delta` (a piece of the reply) |
| `step` | `action` (`reading`, `writing`, `searching_web`, `opening`, `searching_notes`, `using_skill`), `note` (vault-relative id or null), `target` (search query, host name or skill id), `skill` |
| `done` | `cost` (USD-equivalent of subscription usage), `time` (`HH:MM`), plus job-specific fields |
| `error` | `text` |

## Vault and home screen

| Route | Purpose |
| --- | --- |
| `GET /api/state` | `{ vault, layers, base, important, projects, total, links, bytes, updated, agenda, skills }` |
| `POST /api/notes` | `{ title, text }` → `{ created, state }` |
| `GET /api/events` | Server-sent events; `changed` fires when a file in the vault changes |
| `GET /api/notices` | `{ opportunities, travel, proposals, routines }` (counts for the menu dots) |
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
| `POST /api/chat` | `{ text, model, travel? }` → NDJSON. `travel: { query, destination }` is sent by the Travel screen: the agent receives that Query as context, and the Conversation keeps only what the user wrote |

The agent may end a reply with a marker that the page turns into a button:

```
@@opportunities: what to look for, in one sentence@@
@@travel: origin=GRU; destinations=LIS,OPO; depart=2027-03-10; return=2027-03-24; passengers=1; cap=4500@@
```

## Interviews

| Route | Purpose |
| --- | --- |
| `GET /api/processes` | `{ processes, defaults, outcomes, modes }` |
| `POST /api/processes` | `{ company, role, country, currency, mode, link }` → Process |
| `GET /api/processes/:id`, `PATCH /api/processes/:id` | Patch accepts `steps`, `notes`, `outcome`, `role`, `country`, `currency`, `mode`, `link` |
| `POST /api/processes/:id/dossier` | NDJSON; the agent researches and writes `Dossier.md` |

**Process**: `{ id, company, role, country, currency, mode, link, outcome, steps: [{ name, done, when }], current, notes, created, dossier, dossierAt }`.
`mode`: `remote`, `hybrid`, `onsite` or `""`. `outcome`: `hired`, `rejected`, `withdrawn` or `""`. `when`: `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`. `current` is the index of the first step not done, or `-1`.

## Preferences

`GET /api/preferences`, `PUT /api/preferences` → `{ values: { work, travel }, fields: { work: [...keys], travel: [...keys] } }`.

- `work` keys: `skills`, `seniority`, `kind`, `min_hourly`, `min_monthly`, `currency`, `mode`, `countries`, `languages`, `avoid`.
- `travel` keys: `origin`, `passengers`, `baggage`, `max_stops`, `currency`, `avoid_airlines`, `stay_type`, `spending_level`.

## Opportunities

| Route | Purpose |
| --- | --- |
| `GET /api/searches` | `{ searches, source }` |
| `POST /api/searches` | `{ query, name, min, currency, mode }` → Search |
| `PATCH /api/searches/:id` | Change the criteria |
| `PATCH /api/searches/:id/opportunities` | `{ link, state }` → Search |
| `POST /api/searches/:id/run` | NDJSON, read-only agent; `done` carries `{ added, total }` |

**Search**: `{ id, name, query, min, currency, mode, ranAt, created, source, opportunities, discarded: [{ link, title }] }`.
**Opportunity**: `{ title, company, link, sources, pay, mode, location, posted, fit, reason, missing, state, found }`.
`fit`: `high`, `medium`, `low`. `state`: `new`, `seen`, `saved`, `process`; sending `discarded` removes it for good.

## Travel

| Route | Purpose |
| --- | --- |
| `GET /api/travel` | `{ queries, routes, priceSource }` |
| `POST /api/travel/queries` | `{ origin, destinations, depart, return, flexible, passengers, baggage, stops, cap, currency }` → Query |
| `POST /api/travel/queries/:id/run` | NDJSON, read-only agent; `done` carries `{ references }`. Also fills `places` and the Trip cost parts of the cheapest destination |
| `POST /api/travel/queries/:id/cost` | `{ destination }` → NDJSON, read-only agent that researches the stay and the day to day of that destination; `done` carries `{ parts }` |
| `POST /api/travel/routes` | `{ origin, destination, depart, return, flexible, cap, currency }` → Route[] |
| `PATCH /api/travel/routes/:id` | `{ state, cap }` → Route[] |

**Query**: the request fields plus `{ id, created, ranAt, mode: "reference", links: [{ destination, link }], references, overview, costs, places }`.
**Reference**: `{ destination, price, currency, trip, when, airline, stops, source, link, seenOn }`.
**Overview**: `{ destination, range, low, high, currency, season, note, source, link }`. `low` and `high` are 0 when no source gives a range.
**CostPart** (one researched part of a Trip cost, [ADR 0008](adr/0008-trip-cost-in-parts-each-with-its-own-source.md)): `{ destination, part, amount, currency, basis, mode, source, link, seenOn }`. `part`: `stay` (amount per night) or `daily` (amount per person per day). `mode`: `reference` until a live Connection exists. The flight part is the selected Reference; the page adds the three and never converts currencies.
**Place**: `{ code, city, lat, lon }` for the origin and each destination, used by the map.
**Route**: `{ id, origin, destination, depart, return, flexible, cap, currency, state, source, created, lastPrice, lastNotice, link }`. `state`: `active` or `paused`. `source`: `waiting` until a price source is connected.

## Routines and proposals

| Route | Purpose |
| --- | --- |
| `GET /api/routines` | `{ running, routines, log, proposals }` |
| `PATCH /api/routines/:id` | `{ enabled, time }` |
| `POST /api/routines/:id/run` | Starts it in the background, `202` |
| `POST /api/proposals/:id` | `{ action: "accept" \| "reject" }` |

- Routine ids: `searches`, `dossier`, `brief`.
- **Routine**: `{ id, time, enabled, lastRun, ranToday, next }`, where `next` is `today`, `tomorrow`, `now` or `off`.
- **Log entry**: `{ routine, start, duration, cost, result, summary, note }`. `result`: `ok`, `error`, `nothing`.
- **Proposal**: `{ id, title, target, reason, text, state, created, origin }`. `state`: `pending`, `accepted`, `rejected`.

## Skills

| Route | Purpose |
| --- | --- |
| `GET /api/skills` | `{ skills, connections, uses }` |
| `POST /api/skills` | `{ name, description }` → `{ id }` |
| `PUT /api/skills/:id` | `{ description, verbs, connections, instructions }` |

**Skill**: `{ id, name, description, verbs, connections, instructions, uses, lastUse, notes }`.
**Connection**: `{ id, state }` with ids `google-calendar`, `gmail`, `serpapi`, `upwork`, `firecrawl`; `state` is `off` for all of them today.
**Use**: `{ when, skill, notes }`.
