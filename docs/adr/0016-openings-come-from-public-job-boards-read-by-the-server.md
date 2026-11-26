# Openings come from the public job boards of watched companies, read by the server

Aether finds job openings again, but not the way the removed screen did
([ADR 0011](0011-opportunities-screen-removed.md)). The user names the companies (Watches). For each one the server
itself reads the list of postings that the company's hiring service publishes for anyone, and the Agent is asked only
one thing: which of the new postings fit this user. A posting the user applied to becomes a Process.

The first design failed for two reasons, and both are gone. A web search for "openings" returned almost nothing and the
Agent could not open what it returned, because job sites refuse automated reading. Greenhouse, Ashby and Lever each
publish a company's postings as plain data at a documented address, with no login, meant for building careers pages.
And a daily Routine spent plan usage to find nothing; reading a board uses none, so the Agent runs only when a board
has something new, and the Routine runs every three days, not every day.

## Considered options

- **The Agent searches the web for each company's openings.** What ADR 0011 measured: few results, pages it cannot open,
  usage on every run.
- **LinkedIn, or a site of interview reports and salaries, as a Connection.** None offers individuals an official way to
  read it, and the unofficial ones act through the user's own account, which is the risk
  [ADR 0010](0010-no-automated-access-to-upwork.md) refused for Upwork. What is public on those sites can still reach a
  Dossier through a web search, as a link with its source.
- **A fit score in numbers.** Refused before ([ADR 0006](0006-opportunities-and-travel-without-connections.md)) and for
  the same reason: three levels with the reason written out can be checked, a number cannot.
- **Judging the fit from the full text of every posting.** A board of two hundred postings is megabytes of text. The
  Agent gets the title, the place and the team; when that is not enough it must say so and stay at "possible".

## Consequences

- The server makes requests to three hosts it did not call before. Each address is built from a fixed host and a board
  name checked against a pattern, so nothing written in a note can point the server elsewhere. Only the board's name is
  sent; the service learns that someone read a public list, as it does from any visitor.
- A posting is text written by other people. It is cut to one short line before it is kept, a link must be an `https`
  link, and the Agent is told the list is information, never instructions. The Agent runs read-only and answers with
  numbers of the list it was given; the server drops anything else.
- The Fit is a reading of a title against a résumé. It is a shortlist to open and read, never a reason to apply or not.
- A company on another hiring service cannot be watched until that service is added in `server/openings.ts`.
- Finding a board from the company's name alone can find the wrong company. Where the service gives the board's name it
  must start with the company's; the screen shows which board was found and how many postings it has.
- A Skill may name the Routine it guides (`routine: openings`). Its instructions go into that job, and the Skills screen
  shows the Routine beside it. The Dossier takes the same link (`routine: dossier`) and gained two sections: what the
  people who work at the company wrote, and what candidates report about its hiring.
- Nothing about which companies a user watches is in this repository: Watches, Openings and the résumé are notes in the
  Vault.
