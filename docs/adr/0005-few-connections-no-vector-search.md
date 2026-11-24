# Few connections and no vector search to begin with

The Agent reads and writes notes by working directly on the files of the Vault and searches the web with Claude Code's built-in search; there is no Obsidian MCP and no search MCP. Aether starts with no Connection at all and has to work that way; the candidates (Google Calendar, Gmail, SerpApi, Upwork, Firecrawl) stay pending until the user decides to turn each one on. There is also no vector index: the Agent looks through notes by text.

We chose the minimum because every Connection is one more thing that breaks and that uses up the subscription limit. Text search should be revisited when the Vault grows past a few thousand notes.
