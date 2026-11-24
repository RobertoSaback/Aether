# A skill is a file of instructions, not a separate agent

Each Skill is a text file in `Aether/Skills/` in the Vault, read by the single Agent when the work calls for it. We ruled out one agent per skill because separate agents do not see the conversation in progress, use more of the subscription limit and cannot be edited like notes. The format is plain text, so it could serve another model later, but today only Claude runs them ([ADR 0002](0002-claude-code-as-the-engine.md)).

## Consequences

- The server injects the list of skills (name, "when to use" sentence, file path) into the system prompt, and the Agent decides which one applies.
- Use is observed, not declared: the server sees the Agent read a skill file in the tool stream and records the use together with the notes touched in the same job.
- The wording of the rule matters. With a soft instruction the Agent answered well without opening the file; it only read the skill reliably once the rule said that reading it is the first action.
