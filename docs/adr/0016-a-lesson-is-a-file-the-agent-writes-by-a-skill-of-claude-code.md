# A Lesson is a file the Agent writes by following a skill of Claude Code, in a folder of its own

The Learn screen turns a job posting or a topic into a Track of Cards, one concept each, and a Card opens on a Lesson:
a self-contained HTML page with diagrams and questions. Three things here had no precedent in Aether.

**The instructions come from outside the Vault.** The Lesson is the work of the `lesson` skill the user installed for
Claude Code (`~/.claude/skills/lesson`, from the ganeko-skills repository). The Agent is started with slash commands
and user settings switched off, so the skill cannot be called by name. The server reads the skill's `SKILL.md` and
`STYLE.md` and puts their text in the prompt, with four adjustments: the concept is the Card's, the file goes to the
Card's folder, nothing is asked, and nothing is opened. The skill stays the author's: editing `STYLE.md` changes the
next Lesson, and Aether keeps no copy. `AETHER_SKILLS_DIR` points at another folder.

**The Agent writes a file that is not a Note.** A Lesson job runs in a fourth permission mode, *scoped*: the writing
tools are allowed only under `Learn/<track>/lessons/<card>/`. The Track id goes into that rule, so it holds nothing but
letters, digits, spaces, dots, dashes and underscores. Breaking a posting down into Cards stays a read-only job: the
Agent returns data and the server checks it and writes the Track, as with a travel Query.

**What the Agent wrote runs scripts.** A Lesson has a few lines of JavaScript for its questions, and it was written
from pages of the web. So it is never put into the page of Aether: it is shown in a frame, and the server sends it with
a `sandbox` content security policy without `allow-same-origin`. That gives the document an origin of its own, in the
frame and in a tab alike, and the API refuses any request whose origin is not `localhost`. A script in a Lesson cannot
read a Note or start a job.

## Consequences

- A Lesson is as good as the installed skill and costs plan usage: minutes of research and writing per Card. Nothing
  is written until the user asks for it on a Card.
- Without the skill installed the screen still works as a board of Cards, and says the Lesson cannot be written.
- Lessons are not in the history of the Vault ([ADR 0014](0014-the-history-of-the-vault-is-git-and-the-server-writes-it.md)
  commits only `*.md`). What the screen deletes is moved to `Learn/.trash` instead of destroyed.
- The `video-lesson` skill has a place on the Card's window and is not run. It needs Python, Node, ffmpeg and bash
  scripts written for macOS and Linux; running it is a decision of its own.
- The scoped mode was checked on the arguments the CLI receives, with the stand-in. It was not run with the real
  Agent.
