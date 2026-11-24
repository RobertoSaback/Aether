# Trip cost is three parts, each with its own source and its own mode

The Travel screen shows a Trip cost: the flight, the stay and day-to-day spending for a number of days at one destination. No single source gives all three, and none of them is connected yet, so each part is stored and shown on its own, with a `mode` (`reference` or `live`), a source and a date, exactly as a Query already does for flight prices. Turning a Connection on changes one part from `reference` to `live`; the screen and the note format stay the same.

## Considered Options

- One total with one label: rejected. A live flight price added to a hotel figure read on a blog would be shown as one number with one level of trust, which is the mistake [ADR 0006](0006-opportunities-and-travel-without-connections.md) exists to prevent.
- Waiting for the Connections before showing a Trip cost: rejected, for the same reason as in ADR 0006. The experience is designed now and gains each source later.
- Booking.com as the source for the stay: not available. Its official MCP server is limited to approved partners and affiliate accounts, and the third-party servers rely on scraping. The stay is planned on SerpApi's Google Hotels engine, which uses the same key as the flights.

## Consequences

- The Agent returns the parts as data; the server validates and writes them into the Query note. The Agent has no write tools in this flow.
- A part with no source is written as not found, and the total is shown as partial.
- Amounts are returned in the Query's currency, with the original amount kept when the source used another one. The server does no currency conversion.
- With a live source the stay is priced for the Query's dates. When the user changes the number of days on screen, the estimate falls back to the average per night and says so.
- The stay and the day-to-day figures depend on two Travel Preferences: the kind of stay and the level of spending.
- The Cap stays a limit on the flight only. A Trip cost never raises a Notice.
- Trip cost is researched for the cheapest destination of a Query and for each destination the user opens afterwards, not for all of them at once.
