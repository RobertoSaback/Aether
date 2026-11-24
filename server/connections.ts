// Connections: services outside the vault that the agent may read. They are connectors of the user's Claude account
// (claude.ai → Settings → Connectors, or /mcp in Claude Code); Aether does not hold any login of its own.
//
// A connection is used when two things are true: it is connected in the account, and a Skill lists it. Then the agent
// gets the reading tools of that connector and nothing else: no tool that sends, changes or deletes, and no other
// connector of the account (docs/adr/0012).
import { skills, CONNECTIONS } from './skills.ts';

const CLAUDE = process.env.AETHER_CLAUDE || 'claude';
// connection id → the connector's name in the account and the tools the agent may call on it (reading only)
export const WIRED: Record<string, { server: string; read: string[] }> = {
  'google-calendar': { server: 'claude.ai Google Calendar', read: ['list_calendars', 'list_events', 'get_event', 'search_events'] },
};
// "claude.ai Google Calendar" → "mcp__claude_ai_Google_Calendar", the prefix of its tools
export const prefix = (server: string) => 'mcp__' + server.replace(/[^a-zA-Z0-9_-]/g, '_');

/* ---------------- what the account has ---------------- */
// The connectors of the account and whether each is signed in, as "claude mcp list" prints them:
//   claude.ai Google Calendar: https://… - ✔ Connected
export function parseList(text: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^(claude\.ai [^:]+):\s+\S+\s+-\s+(.*)$/);
    if (m) out[m[1].trim()] = /connected/i.test(m[2]) && !/needs|fail|not connected/i.test(m[2]);
  }
  return out;
}
let account: Record<string, boolean> = {}, checkedAt = 0, checking: Promise<void> | null = null;
const FRESH_MS = 5 * 60 * 1000;
async function check() {
  try {
    const env = { ...process.env }; delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
    const proc = Bun.spawn([CLAUDE, 'mcp', 'list'], { env, stdin: 'ignore', stdout: 'pipe', stderr: 'ignore' });
    const timer = setTimeout(() => { try { proc.kill(); } catch {} }, 45000);
    const text = await new Response(proc.stdout).text();
    clearTimeout(timer);
    account = parseList(text);
  } catch { account = {}; }
  checkedAt = Date.now();
}
// Asks the CLI again when the last answer is old. wait: hold until the answer is in (the first time, or on demand).
export async function refresh({ wait = false, force = false } = {}) {
  if (force || Date.now() - checkedAt > FRESH_MS) checking ||= check().finally(() => { checking = null; });
  if (checking && (wait || !checkedAt)) await checking;
}

/* ---------------- what Aether uses ---------------- */
export type State = 'on' | 'ready' | 'off';
// on: connected and listed by a Skill; ready: connected, but no Skill lists it; off: not connected (or not built yet)
export async function connections(): Promise<{ id: string; state: State }[]> {
  await refresh();
  const listed = new Set((await skills()).flatMap(s => s.connections));
  return CONNECTIONS.map(({ id }) => {
    const w = WIRED[id];
    return { id, state: !w || !account[w.server] ? 'off' : listed.has(id) ? 'on' : 'ready' };
  });
}
// What a run of the agent gets: the tools it may call, the connectors it may not even see, and a line for its rules.
export async function forAgent(): Promise<{ ids: string[]; allow: string[]; deny: string[] }> {
  const ids = (await connections()).filter(c => c.state === 'on').map(c => c.id);
  const used = new Set(ids.map(id => WIRED[id].server));
  return {
    ids,
    allow: ids.flatMap(id => WIRED[id].read.map(tool => `${prefix(WIRED[id].server)}__${tool}`)),
    deny: Object.keys(account).filter(server => !used.has(server)).map(prefix),
  };
}
