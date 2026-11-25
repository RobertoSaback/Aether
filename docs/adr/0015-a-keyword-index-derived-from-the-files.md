# A keyword index over the Notes, derived from the files and kept in memory

The Agent finds Notes with text search over the files ([ADR 0005](0005-few-connections-no-vector-search.md)). That
search is literal: in a Vault written in Portuguese, "decisao" does not find "decisão", and a capital letter or a plural
is enough to miss a Note. It also has no order: thirty files that hold a word come back as thirty files. And the screens
had no search at all.

The server now keeps a full-text index of the Notes (SQLite FTS5, which ships inside Bun, so there is still nothing to
install). It ignores accents and capitals, matches the start of a word, and ranks: a rarer word counts for more, and a
word in the title counts six times a word in the text. A query is reduced to its meaningful words and any of them is
enough to match; the ranking puts the Notes with more of them, and rarer ones, first.

The index is in memory and is not a second source of truth ([ADR 0001](0001-vault-as-the-source-of-truth.md)). Each
search first compares the files with what was indexed, by modification time and size, and indexes again only what
changed. Nothing is written to disk, and a restart rebuilds it on the first search.

It is used in two places. The home screen has a search row over the Note list. And a chat message is sent to the Agent
with the paths of the five Notes that best match its words, as a place to look first; the Agent still reads and decides.

## Considered options

- **Vector search.** It finds a Note by meaning when the word is not there, which keywords cannot. It needs a model to
  turn text into vectors, on this machine or through a service the Notes would be sent to. Still deferred, as ADR 0005
  says; what was missing day to day was accents and order, and both are solved without it.
- **An index file in the Vault or beside it.** Faster to start, but a file that can be stale or damaged, and a place
  outside the Notes that holds their text. Indexing a few thousand Notes takes less than opening the page.
- **Giving the Agent a search tool.** It would be an MCP server of Aether's own, loaded in every job, in a design that
  starts the Agent with none. Handing it the matching paths costs one line per Note in the prompt and no tool.
- **Requiring every word.** People and the chat write sentences; requiring all the words of a sentence in one Note
  usually finds nothing.

## Consequences

- The search covers the Notes the Prism covers: the Agent's bookkeeping (Conversations, the usage notes, flight Queries)
  is left out, or every search would return the conversation in which the same words were just typed.
- A match must start a word: "plan" finds "planning", "lanning" finds nothing.
- Common words in English and Portuguese are dropped from a query, and so are single letters.
- The Agent's hint is a list of paths, never the text of a Note, and says it may be unrelated. A message with no
  matching Note is sent exactly as the user wrote it.
- `scripts/search-eval.ts` measures the search against questions whose answer is known (recall and mean reciprocal
  rank), so a change to the index can be compared before and after instead of judged by feel.

## Revisit when

- Searches miss Notes that say the same thing in other words: that is the case for vectors.
- The Vault grows to where comparing every file on each search is felt; the file watcher could then mark what changed.
