// The agent is a child process. These tests replace the Claude Code CLI with a stand-in that records how it was started,
// so the three permission modes are checked on the arguments the real CLI would receive, without spending plan usage.
import { test, expect, describe, beforeEach } from 'bun:test';
import { vault, put, read, exists, agent, calls, flag, events, failure, day, VAULT } from './helpers.ts';
import { ask, job, alone, conversation, newConversation, openConversation, jsonFromReply, ruleRoot, MODELS } from '../server/agent.ts';
import { config, changeRoutine, runRoutine, panel, decideProposal, proposals, notices, log, tick, forgetFailures, RETRY_MINUTES } from '../server/routines.ts';
import { skills, createSkill } from '../server/skills.ts';
import { createProcess, changeProcess } from '../server/career.ts';

const never = new AbortController().signal;
const ROOT = ruleRoot(VAULT);                    // the vault as a permission rule names it: the path itself, except on Windows
beforeEach(() => { vault({}); agent(); });

describe('how the CLI is started', () => {
  test('in chat the agent may edit the whole vault, and only the vault', async () => {
    await events(ask('hello', 'sonnet', never));
    const [c] = calls();
    expect(c.cwd).toBe(VAULT);
    expect(c.prompt).toBe('hello');
    expect(flag(c.args, '--tools')).toEqual(['Read,Glob,Grep,Edit,Write,WebSearch,WebFetch']);
    expect(flag(c.args, '--allowedTools')).toEqual([`Edit(/${ROOT}/**)`, `Write(/${ROOT}/**)`, 'Glob', 'Grep', 'WebSearch', 'WebFetch']);
    expect(flag(c.args, '--permission-mode')).toEqual(['dontAsk']);
  });
  test('unattended it may write only its own folder and the dossiers', async () => {
    await alone('refresh the dossier');
    const allowed = flag(calls()[0].args, '--allowedTools');
    expect(allowed).toEqual([`Edit(/${ROOT}/Aether/**)`, `Write(/${ROOT}/Aether/**)`, `Edit(/${ROOT}/Interviews/**/Dossier.md)`, `Write(/${ROOT}/Interviews/**/Dossier.md)`, 'Glob', 'Grep', 'WebSearch', 'WebFetch']);
    expect(allowed).not.toContain(`Edit(/${ROOT}/**)`);
  });
  test('Regression: a write rule names a Windows folder the way the CLI compares it, or every write is refused', () => {
    expect(ruleRoot('C:\\Users\\me\\My Notes')).toBe('/c/Users/me/My Notes');
    expect(ruleRoot('d:/Vault')).toBe('/d/Vault');
    expect(ruleRoot('/home/me/Notes')).toBe('/home/me/Notes');                              // elsewhere the path is the rule
    expect(`Edit(/${ruleRoot('C:\\Users\\me\\My Notes')}/**)`).toBe('Edit(//c/Users/me/My Notes/**)');
    expect(ROOT).not.toContain('\\');
  });
  test('read-only jobs get no writing tool at all', async () => {
    await alone('draft the plan', { readOnly: true });
    await events(job('check prices', never, { readOnly: true }));
    for (const c of calls()) {
      expect(flag(c.args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch']);
      expect(flag(c.args, '--allowedTools').some(a => /Edit|Write/.test(a))).toBe(false);
    }
  });
  test('every mode: no MCP server, no user settings, no slash commands, no shell, and Upwork is denied', async () => {
    await events(ask('a', 'sonnet', never));
    await alone('b');
    await alone('c', { readOnly: true });
    expect(calls()).toHaveLength(3);
    for (const c of calls()) {
      expect(c.args).toContain('--strict-mcp-config');
      expect(flag(c.args, '--mcp-config')).toEqual(['{"mcpServers":{}}']);
      expect(c.args).toContain('--disable-slash-commands');
      expect(c.args[c.args.indexOf('--setting-sources') + 1]).toBe('');
      expect(flag(c.args, '--disallowedTools')).toEqual(['WebFetch(domain:upwork.com)', 'WebFetch(domain:www.upwork.com)']);
      expect(c.args.join(' ')).not.toMatch(/\bBash\b/);
    }
  });
  test('an API key in the environment never reaches the CLI: usage stays on the subscription', async () => {
    expect(process.env.ANTHROPIC_API_KEY).toBeTruthy();
    await alone('x');
    expect(calls()[0].apiKey).toBe(false);
  });
  test('an unknown model falls back to the first, and the rules carry the date and the skills', async () => {
    await createSkill({ name: 'Career', description: 'Interview prep' });
    await events(ask('x', 'gpt-9', never));
    const c = calls()[0];
    expect(flag(c.args, '--model')).toEqual([MODELS[0]]);
    const rules = c.args[c.args.indexOf('--append-system-prompt') + 1];
    expect(rules).toContain(`Today is ${day()}`);
    expect(rules).toContain('Career');
    expect(rules).toContain('never open a page of upwork.com');
    expect(rules).not.toContain('@@opportunities');
  });
});

describe('the conversation is a note', () => {
  test('whatever the language of the message, the conversation is kept in English', async () => {
    agent({ reply: 'Added to your reading list.\n@@said: Add the book "Grande Sertão" to my\n## reading list@@' });
    await events(ask('Adicione o livro "Grande Sertão" à minha lista de leitura', 'opus', never));
    const note = read(`Aether/Conversations/${day()}.md`);
    expect(note).toMatch(/## You · \d\d:\d\d\n\nAdd the book "Grande Sertão" to my ## reading list\n\n## Aether · \d\d:\d\d\n\nAdded to your reading list\.\n$/);
    expect(note).not.toContain('Adicione');
    expect(note).not.toContain('@@');
    const prompt = calls().at(-1)!.args.join(' ');
    expect(prompt).toContain('Reply in English, whatever language the user writes in');
    expect(prompt).toContain('Everything you write into a file is English too');
  });
  test('a message and its reply are appended to the note of the day, and the session is resumed', async () => {
    agent({ reply: 'Your reading list has **two** items.' });
    const ev = await events(ask('What is on my reading list?', 'opus', never));
    expect(ev.filter(e => e.type === 'text').map(e => e.delta).join('')).toBe('Your reading list has **two** items.');
    expect(ev.at(-1)).toMatchObject({ type: 'done', cost: 0.0123 });
    const note = read(`Aether/Conversations/${day()}.md`);
    expect(note).toStartWith('---\nsession: fake-session-1\nmodel: opus\n---\n');
    expect(note).toMatch(/## You · \d\d:\d\d\n\nWhat is on my reading list\?\n\n## Aether · \d\d:\d\d\n\nYour reading list has \*\*two\*\* items\.\n$/);
    const c = await conversation();
    expect(c.messages.map(m => [m.who, m.text])).toEqual([['me', 'What is on my reading list?'], ['ai', 'Your reading list has **two** items.']]);
    expect(c.model).toBe('opus');
    await events(ask('and then?', 'opus', never));
    expect(flag(calls()[1].args, '--resume')).toEqual(['fake-session-1']);
  });
  test('what the screen adds as context goes to the agent but not into the note', async () => {
    await events(ask('move the run', 'sonnet', never, '[Context: the Planner, 2026-11-25]'));
    expect(calls()[0].prompt).toBe('[Context: the Planner, 2026-11-25]\n\nmove the run');
    expect(read(`Aether/Conversations/${day()}.md`)).not.toContain('Context');
  });
  test('a new conversation hides the earlier messages and forgets the session, keeping the note', async () => {
    await events(ask('first', 'sonnet', never));
    await newConversation();
    expect((await conversation()).messages).toEqual([]);
    expect(read(`Aether/Conversations/${day()}.md`)).toContain('first');
    await events(ask('second', 'sonnet', never));
    expect(calls()[1].args).not.toContain('--resume');
    expect((await conversation()).messages.map(m => m.text)).toEqual(['second', 'Hello from the stand-in agent.']);
  });
  test('a failed run is told to the page and still recorded', async () => {
    agent({ fail: 'Something broke upstream' });
    const ev = await events(ask('hi', 'sonnet', never));
    expect(ev.at(-1)).toEqual({ type: 'error', text: 'Something broke upstream' });
    expect(read(`Aether/Conversations/${day()}.md`)).toContain('_Error: Something broke upstream_');
  });
  test('a login problem is explained in plain words', async () => {
    agent({ fail: 'Invalid API key · Please run /login' });
    const ev = await events(ask('hi', 'sonnet', never));
    expect(ev.at(-1).text).toBe('The Claude login expired. Open a terminal, run "claude" and use /login; then try again.');
  });
  test('one job at a time: a second request while the agent works is refused', async () => {
    agent({ delay: 400 });
    const first = events(ask('slow', 'sonnet', never));
    await Bun.sleep(100);
    const second = await events(ask('impatient', 'sonnet', never));
    expect(second).toEqual([{ type: 'error', text: 'The agent is still busy with the previous request.' }]);
    expect(await alone('a routine')).toBeNull();
    expect((await first).at(-1).type).toBe('done');
    expect(calls()).toHaveLength(1);
  });
  test('the page is told which note the agent is reading, and a skill it opens is recorded with the notes touched', async () => {
    await createSkill({ name: 'Career', description: 'Interview prep' });
    put('Portfolio.md', '# Portfolio');
    agent({ tools: [
      { name: 'Read', input: { file_path: `${VAULT}/Aether/Skills/Career.md` } },
      { name: 'Read', input: { file_path: `${VAULT}/Portfolio.md` } },
      { name: 'WebFetch', input: { url: 'https://www.wise.com/careers/x' } },
      { name: 'Read', input: { file_path: '/etc/passwd' } },
    ] });
    const steps = (await events(ask('prep me', 'sonnet', never))).filter(e => e.type === 'step');
    expect(steps.map(s => [s.action, s.note ?? null, s.target ?? null])).toEqual([
      ['using_skill', 'Aether/Skills/Career.md', 'Career'], ['reading', 'Portfolio.md', null], ['opening', null, 'wise.com'], ['reading', null, null],
    ]);
    const [s] = await skills();
    expect(s.uses).toBe(1);
    expect(s.notes).toEqual(['Portfolio.md']);
  });
  test('the brief opens the conversation of the day as a message from the agent', async () => {
    await openConversation('**Morning brief**\n\nNothing dated today.');
    expect((await conversation()).messages).toEqual([{ who: 'ai', time: expect.stringMatching(/^\d\d:\d\d$/), text: '**Morning brief**\n\nNothing dated today.' }]);
  });
});

describe('data the agent returns', () => {
  test('the JSON block is found wherever it is in the reply', () => {
    expect(jsonFromReply('Here it is:\n```json\n{"a": 1}\n```\nDone.')).toEqual({ a: 1 });
    expect(jsonFromReply('```\n[1, 2]\n```')).toEqual([1, 2]);
    expect(jsonFromReply('first\n```json\n{"old": true}\n```\nthen\n```json\n{"new": true}\n```')).toEqual({ new: true });
    expect(jsonFromReply('{"bare": "json"}')).toEqual({ bare: 'json' });
  });
  test('a reply with no data is an error, not an empty result', async () => {
    expect(await failure(() => jsonFromReply('I could not find anything.'))).toBe('error.bad_data');
    expect(await failure(() => jsonFromReply('```json\n{ broken\n```'))).toBe('error.bad_data');
  });
  test('a job hands the reply to the server and adds what it returns to the last event', async () => {
    agent({ reply: '```json\n{"references": []}\n```' });
    const ev = await events(job(lang => `prompt in ${lang}`, never, { readOnly: true, after: async r => ({ parsed: jsonFromReply(r) }) }));
    expect(calls()[0].prompt).toBe('prompt in en');
    expect(ev).toHaveLength(1);                                         // a read-only job streams no text: the server writes the result
    expect(ev[0]).toMatchObject({ type: 'done', parsed: { references: [] } });
  });
});

describe('routines and proposals', () => {
  const proposal = (id: string, target: string, state = 'pending') => put(`Aether/Proposals/${id}.md`, `---\ntype: proposal\ntarget: ${target}\nstate: ${state}\norigin: brief\ncreated: 2026-11-24T08:00:00.000Z\ntags: [aether]\n---\n\n# Proposal: Next step\n\n## Reason\n\nThe project stalled.\n\n## Append to the end of the note\n\n- [ ] Write the case study\n`);

  test('five routines, in order, with times the user can change', async () => {
    expect((await config()).map(r => [r.id, r.time, r.enabled])).toEqual([['openings', '07:30', true], ['research', '07:35', true], ['calendar', '07:40', true], ['dossier', '07:45', true], ['brief', '08:00', true]]);
    await changeRoutine('brief', { time: '06:15', enabled: false });
    expect((await config())[4]).toMatchObject({ time: '06:15', enabled: false });
    expect(await failure(() => changeRoutine('brief', { time: '25:00' }))).toBe('error.time');
    expect(await failure(() => changeRoutine('searches', { enabled: true }))).toBe('error.routine_missing');
  });
  test('accepting a proposal appends to the note and changes nothing else in it', async () => {
    put('Projects/Portfolio.md', '# Portfolio\n\nKeep this.');
    proposal('p1', 'Projects/Portfolio.md');
    expect((await notices()).proposals).toBe(1);
    await decideProposal('p1', 'accept');
    expect(read('Projects/Portfolio.md')).toBe('# Portfolio\n\nKeep this.\n\n- [ ] Write the case study\n');
    expect((await proposals())[0].state).toBe('accepted');
    expect(await failure(() => decideProposal('p1', 'accept'))).toBe('error.proposal_decided');
    expect((await notices()).proposals).toBe(0);
  });
  test('rejecting only marks it; a target outside the vault or inside the agent folder is never written', async () => {
    put('Note.md', 'text');
    proposal('p1', 'Note.md'); proposal('p2', '../outside.md'); proposal('p3', 'Aether/Preferences.md'); proposal('p4', 'Gone.md');
    await decideProposal('p1', 'reject');
    expect(read('Note.md')).toBe('text');
    expect(await failure(() => decideProposal('p2', 'accept'))).toBe('error.proposal_target');
    expect(await failure(() => decideProposal('p3', 'accept'))).toBe('error.proposal_target');
    expect(await failure(() => decideProposal('p4', 'accept'))).toBe('error.target_gone');
    expect(await failure(() => decideProposal('p4', 'shred'))).toBe('error.action');
    expect(await failure(() => decideProposal('nope', 'accept'))).toBe('error.proposal_missing');
    expect(exists('../outside.md')).toBe(false);
  });
  test('the dossier routine works only on processes with a step in the next two days, unattended', async () => {
    const soon = await createProcess({ company: 'Wise', role: 'Engineer' });
    const later = await createProcess({ company: 'Linear', role: 'Engineer' });
    await changeProcess(soon.id, { steps: [{ name: 'Tech', done: false, when: day(1) }] });
    await changeProcess(later.id, { steps: [{ name: 'Tech', done: false, when: day(9) }] });
    expect(await runRoutine('dossier')).toBe(true);
    expect(calls()).toHaveLength(1);
    expect(calls()[0].prompt).toContain('Interviews/Wise - Engineer/Dossier.md');
    expect(flag(calls()[0].args, '--allowedTools')).toContain(`Write(/${ROOT}/Interviews/**/Dossier.md)`);
    const [run] = await log();
    expect(run).toMatchObject({ routine: 'dossier', result: 'ok', cost: 0.0123 });
    expect((await panel()).routines.find(r => r.id === 'dossier')!.ranToday).toBe(true);
  });
  test('a scheduled routine that fails is tried again later, twice at most, and the others do not wait for it', async () => {
    forgetFailures();
    await changeRoutine('openings', { enabled: false }); await changeRoutine('research', { enabled: false }); await changeRoutine('calendar', { enabled: false }); await changeRoutine('dossier', { enabled: false }); await changeRoutine('brief', { time: '00:00' });
    const brief = async () => (await config())[4];
    agent({ fail: 'the service is busy' });
    await tick();
    expect(calls().length).toBe(1);
    expect((await brief()).lastRun).toBe('');                               // still due today
    expect((await log())[0]).toMatchObject({ routine: 'brief', result: 'error' });
    expect((await log())[0].summary).toMatch(/the service is busy Trying again at \d\d:\d\d\.$/);
    expect((await notices()).routines).toBe(1);                             // and the menu says something failed
    await tick(); await tick();
    expect(calls().length).toBe(1);                                         // not before its time
    await changeRoutine('dossier', { enabled: true, time: '00:00' });
    await tick();
    expect((await config())[3].lastRun).not.toBe('');                       // the next routine went ahead meanwhile
    for (let k = 1; k < RETRY_MINUTES.length; k++) { await runRoutine('brief', { silent: true }); expect((await brief()).lastRun).toBe(''); }
    await runRoutine('brief', { silent: true });                            // the last attempt of the day
    expect((await brief()).lastRun).not.toBe('');
    expect((await log())[0].summary).toBe('the service is busy');
    forgetFailures();
  });
  test('a routine started by hand is not tried again, and one that works after failing is done for the day', async () => {
    forgetFailures();
    agent({ fail: 'boom' });
    await runRoutine('brief');
    expect((await config())[4].lastRun).not.toBe('');
    vault({}); agent({ fail: 'boom' });
    await runRoutine('brief', { silent: true });
    agent({ reply: '```json\n{"brief":"All quiet.","proposals":[]}\n```' });
    await runRoutine('brief', { silent: true });
    expect((await config())[4].lastRun).not.toBe('');
    expect((await log())[0]).toMatchObject({ result: 'ok' });
    forgetFailures();
  });
  test('the brief is written by the server from what the agent returned, with at most two checked proposals', async () => {
    put('Projects/Portfolio.md', '---\ntype: project\n---\n# Portfolio\n- [ ] one\n');
    agent({ reply: '```json\n' + JSON.stringify({ brief: 'Nothing dated today. Start with [[Portfolio]].', proposals: [
      { target: 'Projects/Portfolio.md', title: 'Next step', reason: 'Stalled', text: '# Heading\n- [ ] Write the case study' },
      { target: '../../etc/passwd', title: 'Escape', reason: 'x', text: 'x' },
      { target: 'Aether/Preferences.md', title: 'Own folder', reason: 'x', text: 'x' },
      { target: 'Missing.md', title: 'No such note', reason: 'x', text: 'x' },
    ] }) + '\n```' });
    expect(await runRoutine('brief')).toBe(true);
    expect(flag(calls()[0].args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch']);
    expect(calls()[0].prompt).not.toContain('opportunit');
    expect(read(`Aether/Routines/Brief ${day()}.md`)).toContain('Nothing dated today.');
    const list = await proposals();
    expect(list.map(p => p.target)).toEqual(['Projects/Portfolio.md']);
    expect(list[0].text).toBe('### Heading\n- [ ] Write the case study');   // a proposal cannot add a section to the note
    expect(read('Projects/Portfolio.md')).not.toContain('case study');     // nothing changes until the user accepts
    expect((await conversation()).messages[0].text).toContain('Nothing dated today.');
  });
});
