# The look (theme and text size) is a choice of the device, made of variables

Aether had one look: cream on black, with labels of 7 to 10 pixels on a fixed 1536×864 stage. In a bright room the
black screen is hard to read, and the small labels were small for the person who uses it every day.

- **Two themes, dark and light, as two sets of the same variables.** Every colour in the stylesheets is a variable of
  `:root` (`--cream`, `--bg`, `--line`, `--red` and their `r g b` forms for a colour with its own opacity); the light
  theme is `:root[data-theme="light"]` giving them other values: paper for black, near black for cream, a darker red
  and darker tag colours so that text keeps its contrast. No rule is written twice.
- **Canvases are inverted, not redrawn.** The prism, the map, the weather and the skill cubes draw light lines on
  black. In the light theme a filter (`invert(1) hue-rotate(180deg)`) turns them into ink on paper and keeps red red.
  What a script paints as an inline colour asks `look.js` for the ink of the theme and is told when it changes.
- **The text size is a step added to every text, not a zoom.** `--ts` is 0, 0.75, 1.5 or 2.25 pixels, added to each
  font size and line height under 30 pixels; text that is already large, or sits in a tight place, gets half of it
  (`--ts2`). So a 7.5 pixel label grows by a third and a 22 pixel heading by a twentieth, and the panels stay where
  they were placed.
- **It is kept in the browser** (`localStorage`, key `aether-look`), not in the vault, and set from a small `Aa`
  control in the header, next to the language.

- **The accent is a third choice of the device** (added later). The colour of what is active, the variable `--red`
  named after its first value, is amber, red, cyan, green or violet, set from five swatches in the header and in the
  `Aa` box. Each has a darker value for the light theme. The canvases (the prism, the weather, the columns of the
  Planner) ask `look.js` for the accent and are told when it changes; amber is the default.

## Considered options

- **Zooming the whole stage.** It keeps every proportion and cannot make anything larger than the window allows: the
  stage already fills the screen. The complaint was about the smallest text, which a zoom helps least.
- **A second stylesheet for the light theme.** Every later change to a screen would have to be made twice.
- **Drawing each canvas again with theme colours.** Four drawing modules, each with its own ramps and glows (additive
  light does not exist on paper). The filter gives a good result for all of them at once; a canvas that needs more
  can still read the ink from `look.js`.
- **Keeping the choice in the vault**, with the preferences. The same vault is read on a laptop at night and on a
  monitor by a window; the look belongs to the screen.

## Consequences

- A new rule must use the variables and `calc(Npx + var(--ts))`; a literal colour or size will not follow the theme
  or the setting.
- At the largest size some long labels are cut with an ellipsis instead of overlapping their neighbour.
- A Lesson is a page of its own inside a sandboxed frame and keeps the look its skill gave it.
