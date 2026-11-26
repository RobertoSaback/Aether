# Processes sit on a board from "Applied", and the résumé is dropped on the screen

The Interviews screen showed one Process at a time, its Steps as layers of a prism, and a Process began at the first
interview. Two things were missing: seeing every application at once with where each one stands, and the weeks an
application spends before anyone answers. The résumé the Fit is judged against also had to be saved by hand as a note.

- **A Process starts at a Step called "Applied".** It is an ordinary Step, the first of the default six, so nothing else
  in the model changes: the current Step is still the first one not done.
- **The screen is a board.** One column per Step position, a card per Process in the column of its current Step. A card
  dragged to a column makes every Step before it done; dragged back, it undoes them. An Opening dragged onto the board
  is an application. The selected card shows its Steps, Responses and notes on the right and its Dossier under the
  board, one column per section.
- **The résumé is a file dropped on its box.** Text and Markdown are kept as they are. For a PDF the server runs
  `pdftotext` (poppler) when the machine has it, and says so when it does not. A new résumé clears the Fit of every
  Opening the user has not acted on, and the routine judges them again, a batch at a time.

## Considered options

- **A state "applied" outside the Steps.** A second thing to keep in step with the Steps, in the note and in every reader
  of it (the Planner, the brief, the calendar). A Step named "Applied" costs nothing.
- **Keeping the prism of Steps on this screen.** It showed one Process well and could not show several. The Prism stays
  what the home screen is about.
- **Reading a PDF in the page**, with a library. The page has no build step and loads no code from elsewhere for this;
  a library of that size for one upload is a poor trade.
- **Asking the Agent to read the PDF.** It can, and it would spend plan usage to do what a small local tool does.

## Consequences

- Columns go by position, and their headings are the default Step names. A Process whose Steps were renamed or
  reordered still sits in the right position, and its card says its own Step name.
- A Process created before this has no "Applied" Step and starts one column to the left of where a new one would.
- `pdftotext` is an optional tool of the machine, like Git for the history: without it a PDF is refused with a
  sentence that says what to do. A scanned PDF has no text to take out and is refused the same way.
- The résumé's text goes into the prompt that judges the Fit, as it already did. It is the user's own document, and the
  Agent is in read-only mode for that job.
- Judging again after a new résumé uses the plan: one run of the Agent for every 250 Openings, six runs at most per run
  of the Routine.
