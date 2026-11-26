# Everything kept in the Vault is in English

[ADR 0007](0007-english-structure-two-ui-languages.md) made the structure of the Vault English and left the text inside
notes in whatever language it was written in: the Agent answered in the user's language, and what it wrote unattended
followed the language of the interface. That part is replaced. English is the language of the project and of everything
it keeps; Portuguese is a second language of the interface and nothing more.

- **The Agent replies in English**, whatever language the user writes or speaks in.
- **Everything the Agent writes into the Vault is English**: notes, Tasks, Dossiers, the morning brief, Proposals, the
  reason of a Fit. When the user dictates something in another language, its meaning is written in English; proper
  names, titles of works and quotations stay as they are.
- **The Conversation is kept in English.** When a message is not in English, the Agent ends its reply with a marker
  holding the message in English (`@@said: …@@`). The server saves that in place of the original and never saves or
  shows the marker.
- **The interface language changes the screen only**: labels, buttons and messages of the server.

## Considered options

- **Leaving the text of notes in the language it was written in** (ADR 0007). A Vault in two languages is searched worse
  by a keyword index, and Skills written in one language were judging notes written in another.
- **Translating the user's message with a second run of the Agent.** A whole extra run for every message. The marker
  costs a line in a reply that is being written anyway.
- **Keeping the original message beside the translation.** Then the Vault is not in English.

## Consequences

- A person who writes in Portuguese reads the answer in English.
- The saved message is the Agent's translation, not the user's words. If the Agent leaves the marker out, the message is
  saved as it was typed: the rule is in the prompt, and a prompt is not a guarantee.
- A marker shows for a moment at the end of a reply while it is still being written, as the travel marker does.
- Notes the user writes by hand, in Obsidian, are theirs: Aether does not translate what it did not write.
