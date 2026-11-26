# The link of a posting becomes a Process: read from its board, or by the Agent, never fetched blindly

A Process was typed by hand (company, role, link) or came from an Opening of a watched company. A posting found
anywhere else had to be retyped, and a posting pasted in Learn to study for stayed there, unknown to the Interviews
board.

- **A bar on the Processes board takes the link of a posting.** When the address is on one of the three job boards the
  server already reads (Greenhouse, Ashby, Lever), the posting is looked up in that board's public list and the
  Process is made at once, with its title, place, mode and published pay. No Agent runs.
- **Any other address is read by the Agent**, in a read-only job that returns data; the server checks it and makes the
  Process. When the page cannot be read (a login wall, no posting) the Process form opens with the link filled in.
- **The server does not fetch an address it does not know.** Every address it calls is built from a fixed host and a
  checked name, as before. A pasted link to an unknown site goes to the Agent, whose tools and permissions are the
  ones a read-only job already has.
- **Learn asks before passing a posting on.** A link that starts a Track brings one question, every time: add it to
  the Interviews board too? A Track made from a link also has a button for it later. The Track then becomes the
  Track of that Process ([ADR 0022](0022-a-process-becomes-a-track-by-a-switch.md)).
- The same link is not added twice: the server says which Process already has it.

## Considered options

- **Fetching the pasted page in the server** and reading its title or its structured data. It makes the server a
  client of any address typed into it, including ones on the local network, and most job sites answer a plain
  request with a login page or a script.
- **Adding it as an Opening** of the Companies panel instead of a Process. An Opening belongs to a watched company and
  a board that lists it; a pasted posting has neither. The board is where the person asked for it.
- **Passing every link of Learn to Interviews without asking.** A posting is often studied for without being applied
  to.

## Consequences

- A posting on another site costs a little plan usage to add, and one on the three boards costs none.
- The Process starts at "Applied", like every Process; one added by mistake is deleted from its card.
