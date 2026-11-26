# A Process becomes a Track by a switch, and the switch decides which Cards are on the board

Learn made a Track from what was typed in its bar, and showed one Track at a time. The jobs a person is studying for
are already in Aether, as Processes on the Interviews board, and had to be pasted again. With several jobs at once there
was also no way to say "these two now, that one later" without deleting anything.

- **Every open Process is listed in Learn**, off. Switching it on makes a Track that carries the id of the Process
  (`process` in the header of `Track.md`) and asks the Agent for the breakdown: from the link of the posting, or, with
  no link, from the role and the company by a web search. The prompt also points at `Process.md` and the Dossier of
  that Process. One Process has one Track: switching on again brings the same Track back.
- **Every Track has a switch**, kept in its note (`shown: no` when off). Off takes its Cards off the board and changes
  nothing else: the Cards, their ticks and their Lessons stay in the vault.
- **The board shows every Track that is on**, one under the other, and a field filters the Cards by a word. A Track
  can still be opened alone, where it is renamed, broken down again and deleted.
- **A Track outlives its Process.** When the Process ends or is deleted the Track stays, as a Track like any other.

## Considered options

- **Making the Track when the Process is created.** Every application would spend plan usage on a breakdown nobody
  asked for. The switch is the request.
- **Deleting the Track when switched off.** The ticks and the Lessons, which cost plan usage to write, would go with it.
- **Keeping the switch in the browser.** The Planner or the brief may one day want to know what is being studied, and
  the vault is where Aether keeps what is true on every device.

## Consequences

- A Track made from a Process keeps "role · company" as its name; the breakdown does not rename it.
- The breakdown of a job with no posting link depends on what the Agent finds on the web, and says so when it finds
  nothing.
