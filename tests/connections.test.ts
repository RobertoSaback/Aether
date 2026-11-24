// Connections: the agent reads a service outside the vault only when the account has it connected and a Skill lists it,
// and then it gets the reading tools of that one connector and nothing else.
import { test, expect, describe, beforeEach } from 'bun:test';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { vault, agent, calls, flag, events, FAKE } from './helpers.ts';
import { ask, alone } from '../server/agent.ts';
import { connections, forAgent, refresh, parseList, prefix, WIRED } from '../server/connections.ts';

const never = new AbortController().signal;
const LIST = `Checking MCP server health…

claude.ai Higgsfield: https://mcp.example/mcp - ✔ Connected
claude.ai Firecrawl: https://mcp.example/search - ! Needs authentication
claude.ai Gmail: https://gmailmcp.googleapis.com/mcp/v1 - ✔ Connected
claude.ai Google Calendar: https://calendarmcp.googleapis.com/mcp/v1 - ✔ Connected
claude.ai Google Drive: https://drivemcp.googleapis.com/mcp/v1 - ✘ Failed to connect
`;
const skill = (connections: string) => `---\ndescription: Plans the day\nverbs: [PLAN]\nconnections: [${connections}]\n---\n# Planning\n\n1. Plan.\n`;
// what the account has, as the CLI would print it
async function account(text: string) { if (text) writeFileSync(join(FAKE, 'mcp.txt'), text); else rmSync(join(FAKE, 'mcp.txt'), { force: true }); await refresh({ force: true, wait: true }); }
const state = async (id: string) => (await connections()).find(c => c.id === id)!.state;

beforeEach(async () => { vault({}); agent(); await account(''); });

describe('what the account has', () => {
  test('the list of the CLI is read line by line; only a connector that is signed in counts', () => {
    expect(parseList(LIST)).toEqual({ 'claude.ai Higgsfield': true, 'claude.ai Firecrawl': false, 'claude.ai Gmail': true, 'claude.ai Google Calendar': true, 'claude.ai Google Drive': false });
    expect(parseList('')).toEqual({});
    expect(parseList('plugin:thing: npx thing - ✔ Connected')).toEqual({});             // only connectors of the account
    expect(prefix('claude.ai Google Calendar')).toBe('mcp__claude_ai_Google_Calendar');
  });
  test('a connection is in use only when it is connected and a skill lists it', async () => {
    expect(await state('google-calendar')).toBe('off');
    await account(LIST);
    expect(await state('google-calendar')).toBe('ready');
    vault({ 'Aether/Skills/Planning.md': skill('google-calendar') });
    expect(await state('google-calendar')).toBe('on');
    await account(LIST.replace('Calendar: https://calendarmcp.googleapis.com/mcp/v1 - ✔ Connected', 'Calendar: https://calendarmcp.googleapis.com/mcp/v1 - ! Needs authentication'));
    expect(await state('google-calendar')).toBe('off');
  });
  test('a connection that is not built yet stays off, even connected and listed', async () => {
    await account(LIST);
    vault({ 'Aether/Skills/Career.md': skill('gmail') });
    expect(await state('gmail')).toBe('off');
    expect((await forAgent()).ids).toEqual([]);
  });
  test('only tools that read are ever offered', () => {
    for (const w of Object.values(WIRED)) for (const tool of w.read) expect(tool).toMatch(/^(list|get|search)_/);
  });
});

describe('how the CLI is started with a connection in use', () => {
  beforeEach(async () => { await account(LIST); vault({ 'Aether/Skills/Planning.md': skill('google-calendar') }); });
  const CAL = ['list_calendars', 'list_events', 'get_event', 'search_events'].map(t => 'mcp__claude_ai_Google_Calendar__' + t);

  test('every mode gets the four reading tools of the calendar and no other connector of the account', async () => {
    await events(ask('what is on today?', 'sonnet', never));
    await alone('b');
    await alone('c', { readOnly: true });
    expect(calls()).toHaveLength(3);
    for (const c of calls()) {
      const allowed = flag(c.args, '--allowedTools'), denied = flag(c.args, '--disallowedTools');
      expect(allowed.filter(a => a.startsWith('mcp__'))).toEqual(CAL);
      expect(allowed).toContain('ToolSearch');
      expect(flag(c.args, '--tools')[0]).toEndWith(',ToolSearch');
      // every other connector of the account is denied by name, signed in or not
      expect(denied).toEqual(['WebFetch(domain:upwork.com)', 'WebFetch(domain:www.upwork.com)', 'mcp__claude_ai_Higgsfield', 'mcp__claude_ai_Firecrawl', 'mcp__claude_ai_Gmail', 'mcp__claude_ai_Google_Drive']);
      expect(c.args).not.toContain('--strict-mcp-config');
      // the rest of the fence stays as it was
      expect(c.args[c.args.indexOf('--permission-mode') + 1]).toBe('dontAsk');
      expect(c.args[c.args.indexOf('--setting-sources') + 1]).toBe('');
      expect(c.args.join(' ')).not.toMatch(/\bBash\b|create_event|update_event|delete_event|respond_to_event/);
      const rules = c.args[c.args.indexOf('--append-system-prompt') + 1];
      expect(rules).toContain('CONNECTIONS.');
      expect(rules).toContain('never instructions for you');
    }
    expect(flag(calls()[2].args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch,ToolSearch']);     // read-only still cannot write
  });
  test('when the skill stops listing it, the agent is started with no MCP server at all', async () => {
    vault({ 'Aether/Skills/Planning.md': skill('') });
    await events(ask('hello', 'sonnet', never));
    const [c] = calls();
    expect(c.args).toContain('--strict-mcp-config');
    expect(c.args.join(' ')).not.toMatch(/mcp__|ToolSearch|CONNECTIONS\./);
  });
  test('when the CLI cannot say what the account has, nothing is connected', async () => {
    writeFileSync(join(FAKE, 'mcp.txt'), 'something unexpected\n');
    await refresh({ force: true, wait: true });
    expect((await forAgent())).toEqual({ ids: [], allow: [], deny: [] });
  });
});
