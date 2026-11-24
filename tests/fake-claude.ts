#!/usr/bin/env bun
// A stand-in for the Claude Code CLI. It records how it was called (arguments, prompt, working directory, whether an API
// key leaked into its environment) and answers in the same stream-json format, with whatever the test left for it:
//   reply.txt  the text of the reply (default: a fixed sentence)
//   tools.json a list of tool calls to report before the reply: [{ "name": "Read", "input": { "file_path": "…" } }]
//   delay.txt  milliseconds to wait before answering
//   fail.txt   an error message: the run ends as an error
//   mcp.txt    what "claude mcp list" prints (the connectors of the account)
import { appendFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.FAKE_CLAUDE_DIR!;
const left = (name: string) => (existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8') : '');
if (process.argv[2] === 'mcp') { console.log(left('mcp.txt')); process.exit(0); }
const prompt = await Bun.stdin.text();
appendFileSync(join(dir, 'calls.jsonl'), JSON.stringify({ args: process.argv.slice(2), prompt, cwd: process.cwd(), apiKey: 'ANTHROPIC_API_KEY' in process.env }) + '\n');

const out = (o: unknown) => console.log(JSON.stringify(o));
const wait = Number(left('delay.txt')) || 0;
if (wait) await Bun.sleep(wait);
out({ type: 'system', subtype: 'init', session_id: 'fake-session-1' });
for (const t of JSON.parse(left('tools.json') || '[]')) out({ type: 'assistant', message: { content: [{ type: 'tool_use', name: t.name, input: t.input }] } });
const fail = left('fail.txt');
if (fail) { out({ type: 'result', is_error: true, result: fail, total_cost_usd: 0.001, session_id: 'fake-session-1' }); process.exit(0); }
const reply = left('reply.txt') || 'Hello from the stand-in agent.';
out({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'text' } } });
for (let i = 0; i < reply.length; i += 40) out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: reply.slice(i, i + 40) } } });
out({ type: 'result', is_error: false, result: reply, total_cost_usd: 0.0123, session_id: 'fake-session-1' });
