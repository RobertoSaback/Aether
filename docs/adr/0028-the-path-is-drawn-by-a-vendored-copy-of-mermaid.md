---
status: accepted
---

# The Path is drawn by a vendored copy of Mermaid

A Track can be shown as its Path: its Cards as nodes, an arrow from each Prerequisite to the Card that needs it,
grouped by Section. The Prerequisites are data on each Card (`- after:` lines), checked by the server, which also
writes a generated `mermaid` block into `Track.md` so Obsidian draws the same Path. The page draws it with a copy of
Mermaid kept in the repository (`app/assets/vendor/mermaid.min.js`, loaded the first time a Path is shown) and served
like any other asset: the first library the repository carries itself. It keeps the rules that matter here, no build
step and no network for this screen, and it gives the Path in Obsidian for free.

## Considered options

- **A drawing of Aether's own** (SVG in the look of the other screens). It would match the interface, but Obsidian
  would not show it, and laying out a graph by hand is a project of its own.
- **Mermaid from a CDN**, as the Prism loads Three.js. No file to keep, but the page would fetch code from outside
  each time a study screen opens, and the Path would not work offline.

## Consequences

- The block in `Track.md` is rewritten whenever the Track changes: an edit made to it in Obsidian is lost. The order is
  changed through the Prerequisites.
- The copy of Mermaid (5.7 MB, version 12.4.1, MIT) is updated by hand, as a file in the repository
  (`app/assets/vendor/README.md`).
- The Sections are stacked in study order by invisible links between them, so a Path with few arrows still reads top
  to bottom.
