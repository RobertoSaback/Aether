# A Tag says how a watched company is followed, and the research on a company is written by the server

Every Watch was followed the same way: its board read every three days, and nothing known about the company until the
user applied and a Process got its Dossier. The user follows a few companies closely and others from a distance, and
wants to know a company before applying to it.

- **A Watch can carry a Tag: primary or secondary.** The Tag colours the company and its Openings on the screen.
- **A Tag has its own settings**, kept in the Watches note: how many times a week or a month its companies are looked
  at, whether the Agent researches each company then, which parts the research leaves out, and one line of what else
  to look for. Everything is asked for by default; research is off until the user turns it on.
- **A Routine, "research", runs every day** and does only what is due by those settings: it reads the boards of the
  tagged companies, has the Agent research the ones whose Tag asks for it, and has what is new judged. Started by hand
  it reads every tagged board and researches every primary company now.
- **The research on a company is a note, `Openings/Research/<Company>.md`, written by the server.** The Agent runs in
  read-only mode and answers with the document; the server keeps it only when it has the shape that was asked for.
- **A company can go against its Tag.** Each Watch says whether the Agent researches it by itself: as its Tag says,
  always, or never. The screen marks the companies the Agent reviews, and says how many of the total they are.
- **A company on no board Aether reads can still be a Watch**, followed for research only: nothing is listed for it
  and no address is asked.
- **The parts a Tag leaves out are also left out of the Dossier** of a Process at a company with that Tag.

## Considered options

- **Settings on each company.** Seven companies would mean seven forms to keep alike. Two groups are what the user
  described, and a company changes group with one click.
- **Letting the Agent write the research note itself**, as it does a Dossier. That needs one more path in what the
  unattended Agent may write ([ADR 0003](0003-unattended-agent-writes-only-its-own-files.md)). A document returned and
  checked keeps that list as it is.
- **A Dossier for a company with no Process.** A Dossier is the preparation for one Process, with its Steps; the
  research on a company has no Step to prepare for. Two words for two things.
- **Changing how often the "openings" Routine runs.** It reads every Watch; the Tags are about some of them.

## Consequences

- Research uses the plan: one run of the Agent for each company, eight companies at most in one run of the Routine.
  The screen says so before a run started by hand, and the setting that makes it periodic says so too.
- A company with no Tag is followed as before.
- The research note is replaced each time; the Agent is told to read the last one and keep what still holds. The
  history of the vault has the older versions.
- The Skill that guides the "dossier" Routine also guides the research: its instructions go into both jobs.
