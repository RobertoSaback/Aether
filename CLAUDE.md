# Aether

A local personal assistant: a Bun server (`server/`), one static page (`app/`), and a vault of Markdown notes that is the
only database. The agent is the Claude Code CLI, started as a child process for each job. Start with
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); the words are in [GLOSSARY.md](GLOSSARY.md), the reasons in [docs/adr](docs/adr).

## Commands

- `bun run check`: the type check and the tests. Run it before saying a change is done.
- `bun test tests/planner.test.ts`: one file.
- `bun run demo`: the server on the demo vault at http://localhost:8731, scheduler off.

## Rules of this codebase

- **Never run or test against a real vault.** Tests get a throwaway one from `tests/setup.ts`. For a manual run use a
  copy of `demo/vault` and `AETHER_CLAUDE=tests/fake-claude.ts`, on another port: port 8731 may be the user's own
  Aether, running from this folder as a systemd service. Do not restart or stop that service.
- **Do not run the real agent to try something**: it spends the user's plan usage. The stand-in answers in the same format.
- Notes are read and written through `server/files.ts` (`load`, `store`). A plain `writeFile` on a note is a bug
  ([ADR 0013](docs/adr/0013-the-server-never-overwrites-what-it-did-not-read.md)).
- What the agent may touch is set by the arguments built in `server/agent.ts`, and `tests/agent.test.ts` pins them down.
  A change there needs its test, and usually a decision record.
- The server has no runtime dependency and the page has no build step. Keep it so.
- **English is the language of this project; Portuguese is only a second language of the interface.** Code, comments,
  tests, documents, decision records, commit messages, the demo vault, and everything written into a vault (Skills,
  folder and file names, card fields, every note and its text) are in English, also when the request came
  in Portuguese. Write the English text first; Portuguese exists only as the second dictionary, for a person who
  switches the interface to it. The agent replies and writes in English too, whatever language the user uses
  ([ADR 0017](docs/adr/0017-everything-kept-in-the-vault-is-in-english.md)).
- Text the user reads comes from the dictionaries (`server/i18n.ts`, `app/assets/i18n.js`): English, then its Portuguese
  translation under the same key.
- Documents say only what was run. `ROADMAP.md` has a "Not confirmed" list: add to it instead of overstating.
- Screens are a fixed 1536×864 stage with hand-placed panels. After changing one, look at it: `scripts/walk.py` drives
  a headless browser against a test server.
