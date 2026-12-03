# Aether

A single-user personal assistant that organizes ideas on top of a vault of notes and shows that knowledge as a prism of layers.

## Language

### Knowledge

**Vault**:
The folder of text files that holds every note; the only source of truth in Aether.
_Avoid_: database, store, notes folder

**Note**:
One text file in the Vault, written by the user or by the Agent.
_Avoid_: document, item, record

**Layer**:
A Note that is visible in the Prism. Only the most recently modified notes are layers; the rest sit in the Base.
_Avoid_: slice, level, tier

**Prism**:
The central shape on screen, made of Layers stacked from the oldest (bottom) to the newest (top).
_Avoid_: core, cube, tower

**Base**:
The bottom of the Prism, standing for every Note that is not a Layer right now.
_Avoid_: archive, rest

**Project**:
A Note marked as a project, whose progress is the share of completed tasks inside it.

### Agent

**Agent**:
The thinking part of Aether, which talks to the user and runs Routines.
_Avoid_: bot, assistant, AI

**Routine**:
A job the Agent does on its own at a set time, with the user absent.
_Avoid_: job, scheduled task, cron

**Proposal**:
A change to one of the user's notes suggested by the Agent, which only takes effect once accepted.
_Avoid_: suggestion, pending change

**Conversation**:
One day's exchange of messages between the user and the Agent, kept in the Vault but never shown as a Layer.
_Avoid_: chat (that is the panel), history, session

**Skill**:
A file of instructions kept in the Vault that teaches the Agent how to do one kind of work and names the Connections it may use.
_Avoid_: agent, tool, plugin

**Connection**:
An outside service the Agent reaches to read or act beyond the Vault, such as a calendar or a mailbox.
_Avoid_: MCP, integration, connector

**History**:
The record of what changed in the Notes, kept by Git when the Vault is a repository: one commit for each job of the Agent, apart from the user's own changes.
_Avoid_: backup, versions, undo log

**Usage**:
What one run of the Agent took and used (time, and the USD-equivalent of the subscription usage), kept as one line per run in a note of the month.
_Avoid_: cost (it is not a charge), billing, telemetry

**Notice**:
Something new that Aether shows inside itself (in the menu, on the screen and in the morning brief), once per piece of news.
_Avoid_: notification, alert, push

**Preferences**:
The Vault note holding the user's work profile and planning defaults, which every Plan starts from.
_Avoid_: profile, settings, config

### Career

**Process**:
One application to one role at one company, from first contact to its Outcome.
_Avoid_: interview (that is a Step), application, job

**Step**:
One stage of a Process, in order. The first is "Applied"; then, for example, screening, technical, code review, final, offer.
_Avoid_: phase, round, stage

**Tag**:
Primary or secondary, on a Watch: the group a watched company is in, with how often the group is looked at and whether it is researched.
_Avoid_: label, priority, tier

**Look**:
The theme (dark or light) and the text size of the page on one device, set from `Aa` in the header and kept in the browser.
_Avoid_: skin, appearance settings, zoom

**Research**:
What the Agent found about a watched company, kept as a note. A Dossier is for one Process; Research is for a company with or without one.
_Avoid_: company dossier, profile

**Board**:
The Processes laid out in columns, one per Step position; a card is dragged to the Step its Process reached.
_Avoid_: kanban, pipeline, funnel

**Response**:
What the company answered at some point of a Process, kept as one line with its date.
_Avoid_: feedback, reply, update

**Watch**:
A company whose public job board Aether reads on a schedule.
_Avoid_: monitor, tracker, alert

**Opening**:
One posting on the job board of a Watch, with its Fit; it becomes a Process when the user applies.
_Avoid_: opportunity (that was a removed screen), job, vacancy

**Fit**:
How well an Opening matches the user's résumé and preferences: high, medium or low, with the reason in one sentence.
_Avoid_: score, match, rating

**Dossier**:
The preparation material for a Process: what the company does, what its people wrote, what candidates report, a sourced salary range, likely questions and notes.
_Avoid_: research, brief, file

**Outcome**:
How a Process ends: hired, rejected or withdrawn.
_Avoid_: final status, result

### Learning

**Track**:
A set of things to study, made from a job posting, a Course, a topic or a Process of the Interviews board: `Learn/<track>/Track.md`. Its switch says whether its Cards are on the board.
_Avoid_: course (that is one thing a Track can be made from), roadmap.

**Course**:
A course or certification the user wants to complete, given by the link to its page. A Track made from it follows what its official guide covers.
_Avoid_: certification (a Course may be one), program, exam.

**Section**:
A named group of Cards inside a Track, in the order to study them. In a Track made from a Course it may carry its Weight.

**Weight**:
The share of a Course's exam that a Section covers, as its official guide states it. Never estimated.
_Avoid_: importance, priority.

**Card**:
One concept to learn: its name, the problem it solves, something to practise (build or try), and whether it is learned.
_Avoid_: topic, requirement (a requirement of a posting may become several Cards).

**Prerequisite**:
A Card that should be learned before another one.
_Avoid_: dependency, requirement.

**Path**:
The diagram of a Track's Cards and their Prerequisites, grouped by Section, showing where to start and what comes next.
_Avoid_: roadmap, graph, study map.

**Resource**:
Material worth studying for a Track or a Card, found by the Agent with its source and the reason it is worth it: an official guide, a book, an article, a course, a practice exam.
_Avoid_: link, reference, source (the source of a Track is what it was made from).

**Lesson**:
The page the Agent writes for a Card by following the `lesson` skill of Claude Code. One HTML file, shown sandboxed.

**Cover**:
The drawing of a Card: a physical object that stands for its concept, written by the Agent as one SVG file by following the `anatomy` skill. Drawn when the user asks for it.

### Recall

**Recall**:
The mode of Learn in which the user answers Questions about the Cards they studied, to keep them in memory.
_Avoid_: practice (that is building what a Card asks), game, quiz, flashcards, review

**Question**:
One thing to explain in one's own words about a Card, kept with its Model answer. A Card has several.
_Avoid_: card (that is the concept), prompt, flashcard

**Model answer**:
The best short explanation of a Question, as a senior engineer would give it: correct, with its trade-offs, a concrete example and when not to use it. Written once and kept, so it is a stable thing to learn.
_Avoid_: correct answer, solution, key

**Attempt**:
One answer of the user to one Question, typed or spoken, with its Score and the feedback on it.
_Avoid_: review, try, submission

**Score**:
How right an Attempt is, from 0 to 100, judged against the Model answer.
_Avoid_: grade, points, XP

**Feedback**:
What the user sees right after an Attempt: what was good, what was missing, what was wrong, what to change, a better version of their own answer, and a short explanation of what the Question is about.
_Avoid_: correction (that is the page), review, comments

**Correction**:
A teaching page about the user's mistake on a Question, written in the manner of a Lesson, with examples and the answers that fit each situation. Suggested after a missed Attempt and written only when the user asks for it.
_Avoid_: lesson (that is about a Card), explanation, fix

**Variant**:
A Question that asks about the same idea from another angle, added after the user gets right a Question they had missed.
_Avoid_: retry, follow-up

**Weak point**:
A Question missed again and again, taken out of the queue and sent back to the Card's Lesson.
_Avoid_: leech, failure

**Mastered**:
A Question the user keeps getting right at long intervals, so it comes back only rarely.
_Avoid_: learned (that is a Card's mark), done

### Planning

**Task**:
One thing to do, written as a checkbox line in any Note, optionally with a date and a duration.
_Avoid_: to-do, item, action

**Block**:
A stretch of time on one day reserved for one Task; a Task may have several.
_Avoid_: slot, event, appointment (that comes from a calendar)

**Goal**:
A result the user wants within one week, whose progress is the share of completed Tasks linked to it.
_Avoid_: objective, target, milestone

**Plan**:
The Agent's draft of one day: which Tasks to do and when. It changes nothing until the user accepts it, whole or item by item.
_Avoid_: suggestion, proposal (that is a change to a note), agenda
