// The Variant of a Recall Question: when the user gets right a Question they had missed, the agent writes one new
// Question about the same idea from another angle, so the next check is of the idea and not of the words
// (docs/adr/0026). Nobody waits on it: the request is a mark in the Question's note ("variant: wanted"), and a queue
// writes the Variants one at a time when the agent is free, with the same two read-only runs as any Question, one
// model writing and another checking. A Variant first comes back VARIANT_DAYS days later.
import { background, jsonFromReply } from './agent.ts';
import { allQuestions, variantPrompt, readVariant, checkPrompt, applyChecks, keepVariant, WHO, type Question } from './recall.ts';

export const RETRY_MS = 30 * 1000;

// The two runs for one Question: null when the agent was busy at either (the mark stays, to try again later).
async function write(q: Question): Promise<'busy' | 'done'> {
  const written = await background(variantPrompt(q), { readOnly: true, kind: 'variant', model: WHO.write, limitMs: 10 * 60 * 1000 });
  if (!written) return 'busy';
  let draft = null;
  if (!written.error) {
    try {
      const d = readVariant(q, jsonFromReply(written.reply));
      const checked = await background(checkPrompt([d]), { readOnly: true, kind: 'variant', model: WHO.check, limitMs: 10 * 60 * 1000 });
      if (!checked) return 'busy';
      if (!checked.error) draft = applyChecks([d], jsonFromReply(checked.reply))[0] || null;
    } catch {}
  }
  await keepVariant(q, draft);           // a Variant that could not be written or did not pass the check is not tried again
  return 'done';
}

let working: Promise<void> | null = null, timer: ReturnType<typeof setTimeout> | null = null;
export function kickVariants(): Promise<void> {
  working ??= (async () => {
    try {
      for (;;) {
        const next = (await allQuestions()).filter(q => q.variant === 'wanted').sort((a, b) => (a.attempts.at(-1)?.when || '').localeCompare(b.attempts.at(-1)?.when || ''))[0];
        if (!next) return;
        if ((await write(next)) === 'busy') { later(); return; }
      }
    } finally { working = null; }
  })();
  return working;
}
function later() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; kickVariants(); }, RETRY_MS);
  (timer as any).unref?.();
}
