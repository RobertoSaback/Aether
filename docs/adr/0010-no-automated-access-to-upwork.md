# No automated access to Upwork

Aether does not connect to Upwork and the Agent may not open any page of upwork.com. The official Upwork MCP server was a
planned Connection ([ADR 0005](0005-few-connections-no-vector-search.md)); we dropped it because it acts with the user's
own account, and that account is their income.

Three things weighed against it. The server is not read-only: it has tools that submit proposals, spend Connects and send
messages. Its terms of use are reported to authorize only a specific, user-directed task and to exclude activity that
continuously monitors postings, which is what the daily Searches Routine does. And Upwork may throttle, suspend or
terminate access for usage it judges out of bounds. We could not read the official terms (the pages refuse automated
reading), so the reading above comes from third-party reports; with the account at stake, doubt decides against.

## Considered options

- **Connect the MCP with only its read tools allowed.** Still the user's account making automated searches every morning.
- **Connect it for on-demand searches only, never in a Routine.** Defensible, but one setting away from the risky case,
  for little gain over opening Upwork in a browser.
- **No Connection, but let the Agent read public Upwork pages.** Scraping the site is against its terms too, and the
  requests come from the user's own network.

## Consequences

- `upwork.com` is on a deny-list passed to Claude Code in every permission mode (`--disallowedTools WebFetch(domain:…)`),
  so the rule does not depend on the prompt. The Agent's rules and the search prompt say the same, so it does not waste
  steps trying.
- A posting on Upwork can still appear when a web search returns it. It enters the list as a link with its unknown
  fields marked; the user opens it and applies by hand.
- Freelance search stays thin until another source exists. That is the accepted cost.
