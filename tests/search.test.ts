// Search: a ranked keyword index over the notes that ignores accents and capitals, built from the files on every search
// (docs/adr/0015).
import { test, expect, describe, beforeEach } from 'bun:test';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { vault, put, agent, calls, events, VAULT } from './helpers.ts';
import { search, words, related } from '../server/search.ts';
import { ask } from '../server/agent.ts';

const never = new AbortController().signal;
const ids = async (q: string, limit?: number) => (await search(q, limit)).map(h => h.id);
beforeEach(() => { vault({}); agent(); });

describe('what a search finds', () => {
  test('accents and capitals do not matter, on either side', async () => {
    put('Banco.md', '# Decisão sobre o banco\n\nEscolhi depois de comparar as tarifas.');
    put('Cafe.md', '# Cafe\n\nNo accent here: decisao tomada.');
    expect((await ids('decisao')).sort()).toEqual(['Banco.md', 'Cafe.md']);
    expect((await ids('DECISÃO')).sort()).toEqual(['Banco.md', 'Cafe.md']);
    expect(await ids('café')).toEqual(['Cafe.md']);
  });
  test('the start of a word is enough, the middle is not', async () => {
    put('Plan.md', '# Notes\n\nPlanning the quarter.');
    expect(await ids('plan')).toEqual(['Plan.md']);
    expect(await ids('lanning')).toEqual([]);
  });
  test('any of the words is enough; a word in the title and a rarer word rank higher', async () => {
    put('A.md', '# Portfolio\n\nThree projects.');
    put('B.md', '# Reading\n\nA book about a portfolio of bets, and projects.');
    put('C.md', '# Garden\n\nTomatoes.');
    expect(await ids('portfolio')).toEqual(['A.md', 'B.md']);
    expect(await ids('portfolio tomatoes')).toContain('C.md');
    expect(await ids('portfolio', 1)).toEqual(['A.md']);
  });
  test('each result carries its title and a piece of the text, without the marks of Markdown', async () => {
    put('Projects/Site.md', '---\ntitle: The site\n---\n# Heading\n\n- [ ] Rewrite the **case study** for [[Portfolio|the portfolio]]\n');
    expect(await search('case study')).toEqual([{ id: 'Projects/Site.md', title: 'The site', snippet: 'Rewrite the case study for the portfolio' }]);
  });
  test('the agent\'s own bookkeeping is not searched', async () => {
    put('Aether/Conversations/2026-11-24.md', '# Conversation\n\nzebra');
    put('Aether/Usage/2026-11.md', '# Usage\n\nzebra');
    put('Travel/Queries/x.md', '# Query\n\nzebra');
    put('Animals.md', '# Animals\n\nzebra');
    expect(await ids('zebra')).toEqual(['Animals.md']);
  });
});

describe('the index follows the files', () => {
  test('a new note, a changed note and a deleted note are seen by the next search', async () => {
    expect(await ids('lighthouse')).toEqual([]);
    put('Trip.md', '# Trip\n\nThe lighthouse at the cape.');
    expect(await ids('lighthouse')).toEqual(['Trip.md']);
    put('Trip.md', '# Trip\n\nThe harbour, in the end.');
    expect(await ids('lighthouse')).toEqual([]);
    expect(await ids('harbour')).toEqual(['Trip.md']);
    rmSync(join(VAULT, 'Trip.md'));
    expect(await ids('harbour')).toEqual([]);
  });
  test('searches made at the same time do not index a note twice', async () => {
    put('One.md', '# One\n\nheron');
    const all = await Promise.all([ids('heron'), ids('heron'), ids('heron')]);
    expect(all).toEqual([['One.md'], ['One.md'], ['One.md']]);
  });
});

describe('what is asked of the index', () => {
  test('common words are left out, in both languages; a word is asked for once', () => {
    expect(words('What did I decide about the Acme proposal?')).toEqual(['decide', 'acme', 'proposal']);
    expect(words('O que eu decidi sobre a proposta da Acme, a proposta?')).toEqual(['decidi', 'proposta', 'acme']);
    expect(words('the and of')).toEqual([]);
  });
  test('nothing a person types can break the query', async () => {
    put('Note.md', '# Note\n\nnear and far');
    for (const q of ['"', '" OR (', 'NEAR(a b)', 'title:x', '*', 'a AND', '-- ; DROP', '']) expect(Array.isArray(await search(q))).toBe(true);
    expect(await ids('"far" AND (')).toEqual(['Note.md']);
    expect(await search('x'.repeat(5000))).toEqual([]);
  });
});

describe('the chat is told where to look first', () => {
  test('a message that shares words with notes carries their paths, and the conversation keeps only what the user wrote', async () => {
    put('Reuniões.md', '# Reuniões\n\nDecisão: fechar com o banco digital.');
    await events(ask('qual foi a decisao sobre o banco?', 'sonnet', never));
    const prompt = calls()[0].prompt;
    expect(prompt).toContain('- Reuniões.md');
    expect(prompt.endsWith('\n\nqual foi a decisao sobre o banco?')).toBe(true);
    expect(await related('nothing in common, zzz')).toBe('');
    expect(await related('decisao')).not.toContain('Aether/Conversations');
  });
});
