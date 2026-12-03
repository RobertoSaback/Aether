# The Travel screen is removed

Aether no longer has a screen, an API or a Routine part for flight queries, tracked routes and trip costs. What is left
of the product is about work: openings, interviews, learning, the day's plan, the routines that serve them. Travel stood
apart from all of it, shared no data with the other screens, and was the largest feature still waiting on paid
Connections (SerpApi, Numbeo) to do more than collect references. The user decided it does not belong here.

The Agent can still look up flights or prices when asked in the chat, like any other fact from outside the Vault; it no
longer hands the request to a screen.

## Considered options

- **Keep it until the Connections exist.** It would still be a feature the rest of the product never touches, and the
  screens that are used would keep paying for it in code, tests and the menu.
- **Keep the server part without the screen.** Nothing would read it.

## Consequences

- `Travel/` notes already in a vault are left where they are, stay off the Prism and are not read as Tasks; nothing
  else reads them.
- The Travel section of `Aether/Preferences.md` is no longer read, and is kept as it is when the Preferences are saved.
- The morning brief no longer lists tracked routes, and the menu has no Travel dot.
- An `@@travel: …@@` marker in an older conversation is hidden, as before, and no longer becomes a button.
- SerpApi and Numbeo leave the list of Connections; Gmail stays, for interview invitations and LinkedIn alerts.
- The Planner keeps a table of the busiest airports' cities (`app/assets/cities.js`), to name the place the browser
  detected; the airport search, the table of every airport and the map are gone.
- [ADR 0006](0006-opportunities-and-travel-without-connections.md) and
  [ADR 0008](0008-trip-cost-in-parts-each-with-its-own-source.md) now describe features that no longer exist.
- `/travel` redirects to Home.
