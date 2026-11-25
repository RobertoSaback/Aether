# Contributing

## Running it

[Bun](https://bun.sh), at the version in `.bun-version`. The server has no dependency; `bun install` only brings the type checker.

```bash
bun install
bun run demo          # the server on the demo vault, scheduler off: http://localhost:8731
bun run check         # the type check, then the tests
```

`bun test` uses a throwaway vault and a stand-in for the Claude Code CLI ([tests/fake-claude.ts](tests/fake-claude.ts)):
no network, no plan usage, about three seconds. Never point a test at a real vault.

## How a change is made

1. **A test first, when the change is a behaviour.** The vault is the database, so most tests write notes, call the
   server and read the files back. A bug gets a test marked `Regression` that fails before the fix.
2. **A claim in the README is a test.** If you write that something cannot happen, add it to the table in
   [README.md](README.md#tests) with the file that proves it.
3. **A decision that shapes the design gets a record** in [docs/adr](docs/adr): what was decided, what was turned down
   and why, and what follows from it. List it in the README.
4. **Keep the documents true.** `ROADMAP.md` separates what was confirmed by testing from what was not; move a line
   only when you ran it.
5. Add a line to [CHANGELOG.md](CHANGELOG.md).

The checks run again on every push and pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Conventions

- Code, API, file formats and documentation are in English; the interface is in English and Portuguese, with the same
  keys in both ([ADR 0007](docs/adr/0007-english-structure-two-ui-languages.md)).
- The words of the project are in [GLOSSARY.md](GLOSSARY.md). Use them as defined there.
- Every write to a note goes through `server/files.ts` (`load` and `store`), never straight to the file system.
- No new runtime dependency and no build step without a decision record that says why.
- The agent never gets a shell, and nothing it returns is written before the server has checked it.
