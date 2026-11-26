# One codebase in English, a UI in two languages, an agent that answers in the user's language

> The third point below was replaced by [ADR 0017](0017-everything-kept-in-the-vault-is-in-english.md): the Agent now replies and writes in English always.

The project was built in Portuguese, for a Portuguese-speaking user, and then moved to English so it can be read by anyone. Three things were decided separately, because they have different readers:

- **Code, API, documentation and the structure of the Vault are in English.** Identifiers, routes, JSON fields, folder names, front-matter keys and section headings. One language for everything a developer reads.
- **The interface ships in English and Portuguese.** English is the default and what the screenshots show; a switch in the header changes it. Strings live in one dictionary per language, and the server returns codes (`reading`, `high`, `hired`) rather than sentences so the page can translate them.
- **The Agent answers in the language the user writes in.** Its instructions are in English. What it writes unattended (dossiers, the morning brief) follows the interface language, stored in `Aether/Settings.md` because Routines run with no browser open.

## Considered Options

- Keeping the Vault structure in Portuguese: rejected. The server would read and write Portuguese keys from English code forever. The Vault was new, so migrating it once was cheap (`scripts/migrate-vault.ts`).
- English only: rejected. The user reads the screen every day in Portuguese.

## Consequences

- The text inside notes stays in whatever language it was written in; only the structure around it is English.
- Enumerated values in the Vault are English (`priority: high`, `outcome: hired`), which a Portuguese-speaking user has to learn once.
