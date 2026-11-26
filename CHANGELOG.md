# Changelog

What changed for someone who uses Aether or works on it. The reasons are in the [decision records](docs/adr).

## Unreleased

### Added

- **Learn.** A sixth screen. A job posting (its link or its text) or a topic becomes a Track of Cards, one concept
  each; every part of it can be edited, moved, ticked and deleted, on the screen or in the note. A Card opens a window
  where the agent writes its Lesson with the `lesson` skill installed for Claude Code, in a new *scoped* permission
  mode, and the Lesson is shown sandboxed. A place is kept for the `video-lesson` skill, switched off
  ([ADR 0016](docs/adr/0016-a-lesson-is-a-file-the-agent-writes-by-a-skill-of-claude-code.md)).
- **The tests start the stand-in agent on Windows**, where a script cannot be started as a program: it is compiled once
  per run.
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

- **The server no longer overwrites an edit made elsewhere.** A write is refused (`409`) when the note changed since the
  server read it, and every write replaces the file in one step
  ([ADR 0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md)).
- **A scheduled routine that fails is tried again**, after 5 and then 15 minutes, before giving up for the day. The
  routines after it do not wait.

### Fixed

- A crash in the middle of a write could leave a note cut short.
- The README and the roadmap said no connection was wired in, after Google Calendar was.
- A broken link in ADR 0012.

## Before this file

The project was built in phases, each recorded in [ROADMAP.md](ROADMAP.md) and in [docs/process](docs/process/README.md).
