# The Obsidian vault is the only source of truth

Aether has no database of its own. It reads and writes `.md` files directly in the Vault folder, including Processes, Dossiers, Projects, Searches and the results of Routines. We chose this so that everything Aether creates shows up in Obsidian and the other way round, and so that the notes outlive Aether.

## Consequences

- There are no fast database queries. Every request re-reads the files; any index, if one is ever needed, is derived and can be rebuilt from them.
- Structured data has to live in readable notes. The server owns the format of those notes ("cards", see [VAULT.md](../VAULT.md)) and rewrites the whole file on every change.
- The page learns about outside edits through a file watcher, not through its own writes.
