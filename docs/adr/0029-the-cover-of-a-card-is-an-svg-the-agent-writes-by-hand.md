# The Cover of a Card is one SVG file the Agent writes by hand, shown as an image

A Card on the Learn board was text. The user wanted a drawing on each one, made from something that fits the subject,
by the `anatomy` skill: a concept explained as a real physical object, drawn in isometric solids. The same request
asked for the diagrams inside a Lesson to follow the `diagram-design` skill.

**The skill is followed as an idea and a set of craft rules, not as a build.** `anatomy` builds its figures with a kit
of Node programs and proves them in a headless browser. The Agent of Aether has no terminal
([ADR 0024](0024-a-video-is-made-in-turns-with-the-server-running-the-programs.md)), so it cannot run any of that. The
Cover job sends `SKILL.md` and `references/craft.md` in the prompt and asks for the result directly: one still SVG,
projected by hand with one camera, 30 to 50 solid parts, no script, no text. What the kit and its audit would
guarantee (true depth order, lines that end on something) is left to the Agent's care and is not checked.

**It is a scoped job, like a Lesson.** It writes only under `Learn/<track>/lessons/<card>/`, the file `cover.svg`,
with the same permissions a Lesson has. Only a click on the Card starts it.

**Only a plain drawing counts as a Cover.** The server reads the file and accepts it when it is an SVG with no script,
no event handler, no animation, no image, no link and nothing fetched from outside the file (`plainSvg`). A file that
fails is treated as if it were not there. The page shows the Cover in an `<img>`, where a script would not run even
if one passed; opened on its own, the address answers with a sandbox policy that loads nothing.

**The lit part follows the accent of the look.** The Agent paints the one part the reader should watch with a fixed
amber. An `<img>` cannot take a colour from the page, so the page asks for the Cover with the accent of the device in
the address and the server swaps the amber for it. In the light theme the image is inverted, as the canvases are
([ADR 0021](0021-the-look-is-a-choice-of-the-device.md)).

**The diagrams of a Lesson follow `diagram-design` when it is installed.** Its `SKILL.md` is added to the Lesson
prompt, after the lesson skill and its style. The diagrams are inline SVG inside the Lesson file, in the colours of the
Lesson's own style; the skill's style-guide question, its reference files and its export scripts are left out, since
the Agent can neither ask nor read outside the Vault. Without the skill the Lesson prompt is what it was.

## Considered options

- **The server runs the kit, as it runs the video skill's programs.** The Agent would write a build script and the
  server would run it with Node. That is the path closest to the skill, and it means running code the Agent wrote, the
  weakest point of the video design, for every Card instead of for one film the user asked for. Left for a later
  decision, if hand-written figures turn out too poor.
- **Putting the SVG into the page itself**, so that it could use the page's colours and be animated. A drawing written
  by the Agent after reading web pages would then be markup inside Aether; the check above is a filter of text, not a
  parser. An image is safe without relying on it.
- **A generated bitmap.** It needs a paid image model and a key; the skills were the request.

## Consequences

- A Cover costs one run of the Agent with a long prompt (the skill and its craft reference, about 85,000 characters).
- Covers are drawn one at a time, when asked. Nothing draws them for a whole Track.
- The quality of a Cover written with the real Agent has not been looked at: see the "Not confirmed" list.
