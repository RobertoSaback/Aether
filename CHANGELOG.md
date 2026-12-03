# Changelog

What changed for someone who uses Aether or works on it. The reasons are in the [decision records](docs/adr).

## Unreleased

### Added

- **Courses in Learn.** The bar takes the link of a course or certification, or its name. The agent follows its
  official guide: one section per domain, with the share of the exam the guide gives it, and 20 to 50 cards. A course
  is never offered to the Interviews board; a posting still is, now after the breakdown.
- **The Path of a track.** Every card names the cards to learn before it; PATH shows the track as a diagram, section by
  section, with the learned cards marked, and a click opens the card. LEARN AFTER in a card changes the order, and a
  loop is refused. DRAW THE PATH asks the agent for a track made before. The same diagram is written into the note for
  Obsidian ([ADR 0028](docs/adr/0028-the-path-is-drawn-by-a-vendored-copy-of-mermaid.md)).
- **Resources.** A new track gets what is worth reading, each with why: at least one book, articles and, for a course,
  the official guide, a practice exam and a prep course; each card gets an article about its concept. FIND RESOURCES
  does it for a track made before, and × removes one.
- **Recall before an interview.** When a track prepares for a process whose next step is dated in the next seven days,
  its questions come first until that day, what would come back by then is asked now, and its new questions are not
  held to five a day; the queue shows the interview and how many days are left.
- **Variants and weak points in Recall.** Getting right a question you had missed has the agent write one more about the
  same idea from another angle, checked like the others, for three days later. Three misses make a weak point: it
  leaves the queue, next to the card's lesson, its video when the skill is set up, and BACK TO THE QUEUE.
- **A Correction after a Recall miss.** WRITE THE FULL CORRECTION has the agent write a lesson about your own mistake,
  from your last answer to examples and the answers that fit an interview, a code review and a colleague, ending with
  the model answer; it builds on the card's lesson when there is one. It is written in the background, one at a time,
  shows in a CORRECTIONS list and lights the Learn item of the menu when ready. Above 70 the same thing is a quieter
  EXPLAIN BETTER.
- **Speak a Recall answer.** SPEAK records the answer; it is turned into text on this machine by the speech model the
  video-lesson skill installed, and lands in the box for you to read and fix before it is judged. The recording is not
  kept and does not leave the machine
  ([ADR 0027](docs/adr/0027-a-spoken-answer-is-transcribed-on-this-machine.md)).
- **Recall, in Learn.** RECALL on the board turns the screen into questions about the cards you learned: two per card
  (explain, apply), written by the agent and checked by a second model, each with a model answer and weighted key
  points. You answer in your own words and get a score from 0 to 100, what was good, missing and wrong, what to
  change, your answer improved and the model answer; the question comes back after an interval that grows with each
  right answer. "I do not know", contesting a score once and reporting a wrong model answer are there too. The judge
  runs with no tool beside whatever else the agent is doing
  ([ADR 0026](docs/adr/0026-recall-agents-build-and-judge-the-server-schedules.md)).
- **The VIDEO tab of a Card makes the video.** With the `video-lesson` skill installed and set up, MAKE THE VIDEO
  has the Agent write the script, the scene and the page while this machine records the narration and renders the
  film; the window shows the step it is on and then the video page, with chapters, concepts and questions. A making
  that stopped goes on from where it was.
- **A project idea in the Dossier.** A new section suggests one project to build for the role: a smaller version of
  what the company itself builds, sized for one person with AI tools in two to six weeks, covering the requirements
  of the posting, with milestones, the hard part and how to show it.
- **Cards can be stored and moved to another track.** A Card put away leaves the board and the count and waits in a
  STORED drawer at the foot of its Track; a Card dragged to another Track (or sent there from its sheet) takes its
  tick and its Lesson along. Editing, reordering and deleting were already there; their buttons are now always
  visible on the Card.
- **A posting link becomes a Process.** A bar on the Processes board takes the link of a job posting: one on
  Greenhouse, Ashby or Lever is read from the board at once, any other page is read by the agent. Learn asks, each
  time a link starts a Track, whether to add it to the Interviews board too, and a Track made from a link has a
  button for it ([ADR 0023](docs/adr/0023-a-posting-link-becomes-a-process.md)).
- **Jobs from the Interviews board in Learn, and a switch on every track.** Each open Process is listed in Learn;
  switching it on makes its Track and has the agent break the job down into Cards. A Track switched off keeps its
  Cards in the vault and takes them off the board, which now shows every Track that is on, with a field to filter
  the Cards ([ADR 0022](docs/adr/0022-a-process-becomes-a-track-by-a-switch.md)).
- **A light theme and a text size.** `Aa` in the header, next to the language, switches between the dark look and a
  light one (ink on paper, with the prism, the map and the weather drawn to match) and makes every text larger in
  four steps. The choice is kept in the browser of each device
  ([ADR 0021](docs/adr/0021-the-look-is-a-choice-of-the-device.md)).
- **Learn.** A sixth screen. A job posting (its link or its text) or a topic becomes a Track of Cards, one concept
  each; every part of it can be edited, moved, ticked and deleted, on the screen or in the note. A Card opens a window
  where the agent writes its Lesson with the `lesson` skill installed for Claude Code, in a new *scoped* permission
  mode, and the Lesson is shown sandboxed. A place is kept for the `video-lesson` skill, switched off
  ([ADR 0020](docs/adr/0020-a-lesson-is-a-file-the-agent-writes-by-a-skill-of-claude-code.md)).
- **The tests start the stand-in agent on Windows**, where a script cannot be started as a program: it is compiled once
  per run.
- **Every option of a watched company in one place**: its tag, whether the agent reviews it by itself (as the tag
  says, always, never), research or board reading on the spot, pause, removal. The list marks the companies the
  agent reviews, and **Active** shows every company by name with a switch and a way to take it off. A company can be added with its tag, or with no job board at all, and the openings can be filtered
  by tag.
- **Tags on watched companies.** Primary or secondary, each with its colour, how many times a week or a month its
  companies are looked at, and whether the agent researches each company then. **Research now** does it on the spot;
  what was found about a company shows under the board
  ([ADR 0019](docs/adr/0019-tags-say-how-a-watched-company-is-followed.md)).
- **Airports by name on the Travel form.** Typing a city, a country, an airport or a code in Origin or Destinations
  suggests airports with their codes; the Query then shows the code with its city, region and country, for any of
  5,333 airports (table from OurAirports, public domain).
- **The salary on the card.** A posting that publishes its pay brings it along; otherwise the card shows the typical
  range the dossier found, and the field can be written by hand.
- **A process can be deleted** from its card or its panel. It goes to the vault's trash folder, and the opening it came
  from can be applied to again.
- **The Interviews screen is a board.** Processes sit in columns, one per step, from a first step called "Applied";
  drag a card as it moves on, or an opening onto the board to apply. The dossier of the selected process is under the
  board, a column per section ([ADR 0018](docs/adr/0018-processes-on-a-board-and-a-resume-dropped-on-the-screen.md)).
- **Drop your résumé on the screen** (PDF, Markdown or text): it is kept as a note and every opening is judged again.
- The fit now weighs experience and potential, and openings are listed best fit first.
- **Openings at the companies you watch.** A second tab on the Interviews screen. Name a company and Aether reads its
  public job board (Greenhouse, Ashby or Lever) every three days; the agent says which new postings fit your résumé and
  why, and one click turns a posting into a process
  ([ADR 0016](docs/adr/0016-openings-come-from-public-job-boards-read-by-the-server.md)).
- **Responses on a process**: what the company answered, one dated line each, with the latest on the card.
- **A dropdown on each process card** that moves it to another step or closes it with an outcome.
- **A skill can guide a routine** (`routine: openings` or `routine: dossier` in its header): its instructions go into the
  job, and the Skills screen shows when the routine runs, with a button to run it now.
- **Two sections in the dossier**: what the people who work at the company wrote, and what candidates report.
- **A note reader on the home screen**: a click on a note opens its text in the Notes panel, which can grow wider,
  taller or over the whole screen, as the chat does. The notes the agent
  read or cited in its last reply now glow in the list, including the ones that are not layers.
- **Routines that are not daily**: each routine has the number of days between its runs.

- **Search over the notes.** A search row on the home screen's note list, and `GET /api/search`. It ignores accents and
  capitals, matches the start of a word and ranks the results. A chat message now reaches the agent with the notes that
  best match its words ([ADR 0015](docs/adr/0015-a-keyword-index-derived-from-the-files.md)).
- **History of the vault in Git.** When the vault is a Git repository, every job of the agent is one commit that names
  the job, apart from what changed outside it, so one job can be undone with `git revert`
  ([ADR 0014](docs/adr/0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md)).
- **A usage note per month** (`Aether/Usage/`): one line for every run of the agent, with its kind, mode, model, time,
  cost and result. `bun scripts/usage.ts` sums it up by kind of job.
- **`scripts/install.sh`**: sets up the service and the launcher for this copy of the repository; safe to run again.
- **`scripts/search-eval.ts`**: measures the search against questions whose answer is known.
- **Checks on every push**: a type check (`bun run typecheck`) and the tests, in GitHub Actions.
- Tests that the documentation's links lead to files that exist and that the number of tests it gives is right.

### Changed

- The menu order is Home, Interviews, Learn, Planner, Skills.
- A new process has six steps, starting with "Applied". The steps of the open process are a list; the prism of steps
  left this screen.
- One run of the openings routine judges everything that waits, a batch of 250 at a time.
- **Everything kept in the vault is in English.** The agent replies and writes in English whatever language you use,
  and a message written in another language is saved in English
  ([ADR 0017](docs/adr/0017-everything-kept-in-the-vault-is-in-english.md)). The interface still has Portuguese.
- **The server no longer overwrites an edit made elsewhere.** A write is refused (`409`) when the note changed since the
  server read it, and every write replaces the file in one step
  ([ADR 0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md)).
- **A scheduled routine that fails is tried again**, after 5 and then 15 minutes, before giving up for the day. The
  routines after it do not wait.

### Removed

- **The Travel screen.** Flight queries, tracked routes and the trip cost are gone, with their routes in the API, the
  airport search and the map; the morning brief no longer lists routes, and SerpApi and Numbeo leave the Connections.
  `Travel/` notes and the Travel section of the Preferences stay in the vault untouched, and `/travel` opens Home. The
  agent still looks up flights when asked in the chat
  ([ADR 0025](docs/adr/0025-travel-screen-removed.md)).

### Fixed

- **On Windows the Agent could not write.** The write rules named the Vault as `C:\Users\…`, a form the CLI does not
  compare paths in, so every Edit and Write was refused while reading worked. The rules now name it as `/c/Users/…`.
- The Learn board was drawn as columns of one letter: the Interviews board used the same class names. They were renamed.
- A crash in the middle of a write could leave a note cut short.
- One test failed when run after 21:00 in Brazil: the test runner and the server it started disagreed on the day.
- The README and the roadmap said no connection was wired in, after Google Calendar was.
- A broken link in ADR 0012.

## Before this file

The project was built in phases, each recorded in [ROADMAP.md](ROADMAP.md) and in [docs/process](docs/process/README.md).
