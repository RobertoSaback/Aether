# Opportunities and Travel start without connections and say what they do not know

Both flows were designed in full but built first on the built-in web search alone, because the user decided to turn Connections on later. Instead of hiding the gap, the screen shows it: Opportunities states that its source is the public web and marks every missing field; Travel runs in Reference mode, with a ready-made Google Flights link and prices that always carry a source and a date and are never presented as current.

## Considered Options

- Showing the prices the Agent finds on the web as current: rejected. Flight prices change by the hour, and a purchase decided on a stale figure is the most expensive mistake this flow can cause. In our own test the cheapest Reference was R$ 3,533 while the live Google Flights page showed R$ 4,623 for the requested dates.
- A numeric fit score: rejected. The Agent has no way to measure one; three levels with the reason written out can be checked.
- Waiting for the Connections before building the screens: rejected. The design and the experience were the user's priority.

## Consequences

- Both flows are read-only: the Agent runs without write tools, and the server writes the result.
- The server owns the format of Search, Query and Route notes. The Agent returns data; the server validates it, removes duplicates and writes.
- Actually watching a Route depends on a price source (SerpApi) or on Gmail reading Google Flights alert e-mails. Until then a Route is stored as "waiting for a price source".
