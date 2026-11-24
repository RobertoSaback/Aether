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

**Notice**:
Something new that Aether shows inside itself (in the menu, on the screen and in the morning brief), once per piece of news.
_Avoid_: notification, alert, push

**Preferences**:
The Vault note holding the user's work profile, travel defaults and planning defaults, which every Search, Query and Plan starts from.
_Avoid_: profile, settings, config

### Career

**Process**:
One application to one role at one company, from first contact to its Outcome.
_Avoid_: interview (that is a Step), application, job

**Step**:
One stage of a Process, in order (for example screening, technical, code review, final, offer).
_Avoid_: phase, round, stage

**Dossier**:
The preparation material for a Process: articles about the company, a sourced salary range, likely questions and notes.
_Avoid_: research, brief, file

**Outcome**:
How a Process ends: hired, rejected or withdrawn.
_Avoid_: final status, result

**Opportunity**:
A job or freelance project the user is still weighing; it becomes a Process when they decide to apply.
_Avoid_: job (only one kind), lead, listing

**Search**:
A saved set of criteria the Agent uses to look for Opportunities, together with what it has found so far.
_Avoid_: alert, filter, query (that is Travel)

**Fit**:
How well an Opportunity matches the Preferences, in three levels (high, medium, low), always with the reason written out.
_Avoid_: score, rating, match

### Travel

**Query**:
A one-off question about flights: origin, destinations, dates, passengers and limits, answered on the spot.
_Avoid_: search (that is Opportunities), quote, lookup

**Route**:
A trip the user asked to keep watching over time, with a Cap.
_Avoid_: alert, tracker, leg

**Cap**:
The highest flight price the user accepts on a Route or Query; a price at or below it raises a Notice. It never applies to a Trip cost.
_Avoid_: limit, target, budget

**Reference**:
A flight price read on a public page, with its source and date, which is not the current price.
_Avoid_: price, quote, estimate

**Flight**:
One bookable option for a Query at its current price, with airline, times, duration and stops; it only exists once a live price Connection is on.
_Avoid_: reference (that is a price read on a public page), ticket, fare

**Trip cost**:
An estimate of what the whole trip costs for a given number of days at one destination: the flight, the stay and day-to-day spending, each part with its source.
_Avoid_: budget, average cost, quote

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
