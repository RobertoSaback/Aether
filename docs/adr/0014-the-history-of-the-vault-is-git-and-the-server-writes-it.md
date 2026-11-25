# The history of the Vault is Git, and the server writes it

In a chat the Agent may change any Note ([ADR 0003](0003-unattended-agent-writes-only-its-own-files.md)). The rule that
makes this acceptable is that everything it changes is a file the user can read and put back. Reading was true; putting
back was not: once a Note was rewritten, the earlier text was gone.

When the Vault is a Git repository, the server now records every job as a commit. Before a job starts it commits what
changed since the last commit, under the subject "Changes outside the agent": the user's own edits and what the screens
wrote. When the job ends it commits again, with a subject that names the job ("Chat: add this to my list", "Dossier:
Wise", "Routine: brief") and its facts as trailers: the kind of job, the permission mode, the model and the result. So a
job's commit holds what that job did, and `git revert` undoes one job and nothing else.

It is on when the Vault folder has a `.git`; `scripts/install.sh --history`, or `git init` in the Vault, turns it on.
`AETHER_NO_HISTORY` turns it off for a Vault that is a repository for another reason.

## Considered options

- **Copies of each Note before it changes** (a `.history` folder). A second store to prune and to explain, without the
  tools Git already has for reading a change and reverting it.
- **Letting the Agent commit.** It would need a shell, which no permission mode has, and the record of what the Agent
  did would be written by the Agent.
- **Making every Vault a repository on first run.** A folder of personal notes is the user's; turning it into a
  repository without being asked is not Aether's call, and some vaults are already synced by other means.
- **Committing on every file change, from the file watcher.** Many small commits with no meaning. A job is the unit the
  user thinks in: "undo what that chat did".

## Consequences

- Only Notes (`*.md`) are committed. Obsidian's settings, attachments and anything else the user staged stay out, so an
  existing repository with its own habits is not disturbed.
- Commits are made as "Aether", with no hooks and no signing: a hook or a passphrase prompt would hang a Routine that
  runs with nobody at the keyboard. The log shows at a glance which commits are Aether's.
- A commit that cannot be made (no Git, a rebase in progress) is skipped and the job goes on. The record is worth less
  than the job.
- An edit the user makes in Obsidian while a job is running lands in that job's commit: the server cannot tell the two
  apart. The commit before the job is the clean point to compare with.
- Nothing is pushed. Sending the history elsewhere is the user's decision, as syncing the Vault already was.
- There is no undo button yet; undoing is `git revert` in the Vault. The page reloads by itself, through the file watcher.
