# A video is made in turns of the Agent, and the server runs the skill's programs between them

The window of a Card had a place for the `video-lesson` skill and did not run it
([ADR 0020](0020-a-lesson-is-a-file-the-agent-writes-by-a-skill-of-claude-code.md)). The skill is not one piece of
writing, as a Lesson is. It is a script, a recorded narration, an animated scene written as code, a review of that
scene on rendered frames, a render, and a page around the film; four of those steps are programs (`voice.sh`,
`review.sh`, `render.sh`, `page.py`), and the Agent of Aether has no tool that runs a program.

**The Agent does not get a terminal.** The alternative was to allow it `Bash` for this job. A terminal is not
something the permission rules can hold to one folder, and this job reads pages of the web: one instruction hidden in
a page would have the whole machine. So the split is by kind of work. The Agent writes the three files that need
judgement (`script.json`, `scenes.tsx`, `page.json`), in the scoped mode, only under the Card's folder. The server runs
the skill's programs, by fixed names, with the Card's folder as their only argument.

**One job, several turns, one session.** A new function, `turns`, keeps the lock of the Agent for the whole making and
resumes the same session of Claude Code at each turn, so the skill is sent once and what the Agent read while writing
the script it still knows when it corrects the scene. Between turns the server tells it what the program printed. The
review is a loop of at most three rounds, and the word of the Agent is not enough to leave it: the render starts only
after a round in which the program itself passed.

**The skill's files travel in the prompt.** The skill lives outside the Vault, where the Agent may not read. The server
puts in the turns the files each one needs: `SKILL.md` and the example script at the start, and `STYLE.md`, the
template and the engine's kit with the scene. As with the Lesson, Aether keeps no copy.

**A making goes on from what the folder holds.** A step whose result is already there is not done again, so a making
that stopped at the render does not pay for the script twice. "Make again" moves what was made to `Learn/.trash`
first.

**What the scene is, is code the Agent wrote, and the server runs it.** `scenes.tsx` is bundled and run in a headless
browser by the skill's engine, on this machine, as the user. This is the weakest point of the design: a scene written
under the influence of a hostile page could do there what a terminal would. It is narrower than a terminal (the file
has to pass the type check as a scene, and the Agent never sees the result of anything but the review), and it is the
same risk the skill carries when run from Claude Code by hand. It is the reason the video is never made by a routine:
only a click on the Card starts it, after a confirmation.

**The film is served in pieces, the page sandboxed.** `video.html` links the film, the poster and the written lesson by
relative addresses, so the four files are served under one path, by name; nothing else of the folder is. The page gets
the same `sandbox` policy as a Lesson. The film answers `Range` requests so that it can be played from any point.

## Consequences

- A video costs far more than a Lesson: several long turns of the Agent and about ten minutes of this machine's
  processor for a four-minute film. The Agent is busy for all of it; the chat and the routines wait.
- It needs the skill's one-time setup (Python environment, the engine's packages, ffmpeg). The screen says which of
  the two is missing: the skill or its setup.
- Films are not in the history of the Vault, as Lessons are not.
- The page loads its fonts from Google Fonts, as the skill's template does.
- Checked: the turns, their arguments and the order of the programs with stand-ins for the Agent and the skill; the
  skill's real programs on its own example, on Linux. Not run: a whole video with the real Agent.
