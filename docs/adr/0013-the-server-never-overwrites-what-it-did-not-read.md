# The server never overwrites a note it did not just read, and never leaves half a note

Three writers share the Vault: the user in Obsidian, the Agent, and the server. The server keeps structured notes by
reading a file, changing it in memory and writing the whole file back ([ADR 0001](0001-vault-as-the-source-of-truth.md)).
Between the read and the write there is a gap: an edit made in Obsidian inside it was silently replaced by the server's
older copy. And the write itself was a plain write to the file, so a crash or a full disk in the middle left a note cut short.

Two rules close both, in one module every write goes through (`server/files.ts`):

- **A write replaces the file in one step.** The text goes to a temporary file in the same folder and is renamed over
  the note. A reader sees the old note or the new one, never a piece of either.
- **Inside one piece of work, a write is refused when the note is no longer what was read.** A piece of work is one
  request, one job of the Agent or one run of a Routine. The server remembers the text of each note it reads there, and
  before writing compares it with the file. If they differ, nothing is written and the request fails with a message that
  asks the user to try again; the page has already reloaded, because the file watcher saw the same edit.

## Considered options

- **Locking the file while the server works on it.** Obsidian and the Agent's tools do not ask for a lock, so it would
  only protect the server from itself, which the one-job-at-a-time rule already does.
- **Merging the two versions.** The server would have to guess what an edit meant. The user is one click away from
  repeating the action on the note as it is now.
- **Comparing modification times.** Cheaper, but two writes in the same instant look alike, and a file touched without
  being changed looks different. Notes are small: comparing the text costs nothing that matters.
- **A version passed by hand from every read to every write.** Explicit, but dozens of functions would carry it, and one
  that forgot would be unprotected without anyone noticing. Remembering the reads of the piece of work covers a new
  function without it knowing.

## Consequences

- A write that reads nothing first (a new note, a note regenerated from scratch) is not checked; there is nothing it
  could have missed.
- The newest read is the one that counts, so code that reads again right before writing keeps working, and the window
  for a refusal is the few milliseconds in between.
- The temporary file's name starts with a dot, which the file watcher, the vault scan and Obsidian all ignore.
- A note that is a symbolic link stays one, and a note's permissions are kept.
- This protects against the server. Two edits made by the user and the Agent to the same note at the same moment are
  between Obsidian and the Agent's own tools, as before.

## Amendment: a page that holds a text sends back its version

The rule above covers one piece of work, which lasts a request. The editor of a Skill is a different case: the page reads
the Skill, the user types for minutes, and each save sends the whole text back. `changeSkill` read the file and wrote it
in the same request, so the check passed, and an edit made meanwhile in Obsidian or by the Agent was replaced by the
page's older copy. The page does reload when the Vault changes, but not while the cursor is in the editor, which is
exactly when it matters.

So a Skill is served with a **version**, the first 12 characters of the SHA-256 of its file's text, and a save names the
version it was made on. Inside the request the server compares it with the file: equal, it writes and answers with the
new version; different, or missing, it answers `409` and writes nothing. The page saves one request at a time, each with
the version the one before returned. On a `409` it stops saving, keeps the text on screen and offers to load the Skill
as it is now; the user decides what to carry over.

Considered:

- **Making the version optional.** A caller that forgot it would be unprotected without anyone noticing, the same
  objection as to a version passed by hand above. Required, forgetting fails at the first save.
- **Merging on the server**, field by field or line by line. The server would be guessing what an edit meant, as before.
- **Reloading the editor while the user types.** It would take the text from under the cursor.

A version is passed by hand only where a whole text leaves the server and comes back later; a small change (a task
line, a block, one field) is applied to the file as it is at that moment and needs none. **Not covered yet:** the notes
field and the list of Steps of a Process on the Interviews screen have the same shape as the Skill editor and still go
back without a version. Any new editor of whole texts needs the same check.
