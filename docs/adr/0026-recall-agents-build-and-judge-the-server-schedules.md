---
status: accepted
---

# In Recall, the Agent writes the Questions and judges the Attempts; the server decides when a Question comes back

Recall keeps the Cards of Learn in memory: the user explains a Question in their own words and sees the Model answer.
The Agent does the parts that need judgement and the server does the rest. The Questions, their Model answers and what
a good answer must contain are written in advance, in a batch, by a read-only job, and kept in the Vault; a second
read-only pass checks the Model answers for mistakes before they are kept. Each Attempt is judged by one short
read-only job that returns a Score from 0 to 100 and the feedback, and the server stores it. When a Question comes back
is computed by the server from the Scores, with a known spaced-repetition rule, never by the Agent.

The judge works only from the Model answer and the rubric kept with the Question, which were already checked, so it
needs no web search; its Feedback includes a short explanation of the subject. A Correction, the long teaching page in
the manner of a Lesson, is suggested after a missed Attempt but written only when the user asks for it, and a video
only for a Weak point, also on request. Plan usage is spent on teaching only when the user chooses to. A Correction
starts from the sources already read (the checked Model answer, and the Card's Lesson when there is one) and searches
the web only when the Card has no Lesson.

## Considered options

- **Writing the Model answer when the card is turned.** It would change every time, so there would be nothing stable
  to learn, and every Attempt would wait for it and spend plan usage on it.
- **Several agents on each Attempt** (a judge, a critic, a coach). Each one adds seconds between answering and seeing
  the result, and usage on every Attempt; one judge with a clear rubric is enough there. The heavy work is done once, in
  the batch.
- **Letting the Agent choose the next interval.** It cannot be tested, and it drifts; a rule in the server gives the
  same interval for the same history.
- **A Correction written after every missed Attempt.** A bad session would start ten long jobs with web research; the
  short explanation in the Feedback covers most misses, and the user asks for the page when it does not.
- **No check of the Model answers.** A mistake in a Model answer is the worst defect this feature can have, because the
  user learns it by heart; the check costs once per Question.

## Consequences

- Turning a card is instant: the Model answer is already in the Vault, and the user may edit it.
- The cost of Recall is one short job per Attempt and one batch per set of Cards, all on the Usage note.
- The rule that schedules a Question is plain code, covered by tests.
- A Correction is asked for and then waits in a queue kept in the Question's note, so it survives a restart. One is
  written at a time, by a scoped job that writes only its own file and takes the agent's lock like any other; when
  the agent is busy the queue tries again half a minute later. There is no daily limit, since each one is asked for;
  the button shows what one usually costs, from the Usage notes. A Question keeps one Correction, the one of its last
  mistake, and asking again rewrites it.
- A miss recovered (a right answer after a wrong one) asks for one Variant: a Question about the same idea from another
  angle, aimed at what was wrong before. It is written by a queue like the Corrections', with the same two read-only
  runs as any Question, and first comes back three days later. A Question gets one Variant; a Variant gets none.
- Three misses make a Weak point: out of the queue, next to its Lesson, its video when the skill is set up, and a way
  back into the queue, starting over.
- Before an interview (the dated current Step of an open Process, within seven days, whose Track is in Recall) the
  Questions of that Track go first, the nearest interview first; a Question that would come back by the day of the
  interview is asked now, one that would come back after it is left alone, and its new Questions are not held to the
  daily five. Its Cards also get their Questions written first.
