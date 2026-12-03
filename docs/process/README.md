# How it was built

This folder is the record of the build, kept as it happened. The screenshots here show the interface in Portuguese,
because the project was built in Portuguese first and translated afterwards ([ADR 0007](../adr/0007-english-structure-two-ui-languages.md)).
Current screenshots are in [`../img/`](../img).

## The first screen

The home screen started as a still image and a six-second video made on a design canvas
([`design/`](../../design)). It was rebuilt as a live page in two phases: the prism alone, then everything around it.

| File | What it is |
| --- | --- |
| [home-plan.html](home-plan.html) | The element-by-element plan: what each part of the image is and how it would be rebuilt |
| [home-steps.md](home-steps.md) | The build log, with the differences that remained |
| [home-vs-reference.jpg](home-vs-reference.jpg) | The finished page next to the reference image |
| [home-recording.mp4](home-recording.mp4) | A recording of the page at that point, still with canned chat answers |

## One screenshot per phase

| File | Phase |
| --- | --- |
| [phase1-vault.png](phase1-vault.png) | 1. Local server and vault: the screen shows real notes |
| [phase2-speaking.png](phase2-speaking.png) | 2. Real chat: the prism pulses and cited layers light while the agent answers |
| [phase3-interviews.png](phase3-interviews.png) | 3. Interviews: processes, steps and a dossier written by the agent |
| [opportunities.png](opportunities.png), [travel.png](travel.png) | Opportunities and Travel, added between phases 3 and 4 and later removed |
| [phase4-routines.png](phase4-routines.png) | 4. Routines, proposals and notices |
| [phase5-skills.png](phase5-skills.png), [phase5-home.png](phase5-home.png) | 5. Skills as vault files; the home column shows the most used |
