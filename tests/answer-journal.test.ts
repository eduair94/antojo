import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AnswerJournal } from '../scripts/taxonomy/answers';

const DAY = 86_400_000;
let dir: string;
let path: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'answers-'));
  path = join(dir, 'deep', 'answers.jsonl');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('AnswerJournal', () => {
  it('has an answer on disk as soon as it is added, so a run killed right after keeps it', () => {
    new AnswerJournal(path).add('a', { items: [1] });
    // Another process, no goodbye from the first.
    expect(new AnswerJournal(path).get('a')).toEqual({ items: [1] });
  });

  it('loses only the line cut short when the run was stopped', () => {
    const first = new AnswerJournal(path);
    first.add('a', 1);
    first.add('b', 2);
    appendFileSync(path, '{"key":"c","at":17');
    const next = new AnswerJournal(path);
    expect([next.get('a'), next.get('b'), next.get('c')]).toEqual([1, 2, undefined]);
    next.add('d', 4);
    expect(new AnswerJournal(path).get('d')).toBe(4);
  });

  it('asks again after three weeks', () => {
    new AnswerJournal(path, () => 0).add('a', 1);
    expect(new AnswerJournal(path, () => 20 * DAY).get('a')).toBe(1);
    expect(new AnswerJournal(path, () => 22 * DAY).get('a')).toBeUndefined();
  });

  it('remembers which model answered', () => {
    const first = new AnswerJournal(path);
    first.add('a', 1, 'gemini-x');
    first.add('b', 2);
    const next = new AnswerJournal(path);
    expect([next.model('a'), next.model('b'), next.model('c')]).toEqual(['gemini-x', undefined, undefined]);
  });

  it('takes a changed prompt or input as another question', () => {
    const request = { tier: 'haiku', request: { system: 'x', messages: ['milanesa'] } };
    expect(AnswerJournal.key(request)).toBe(AnswerJournal.key(structuredClone(request)));
    expect(AnswerJournal.key(request)).not.toBe(AnswerJournal.key({ ...request, request: { ...request.request, system: 'y' } }));
  });
});

describe('paid work is never lost', () => {
  const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');

  it('every classification script asks Claude through askClaude, which keeps each answer', () => {
    const direct = readdirSync(join(process.cwd(), 'scripts/taxonomy')).filter(
      (file) => file.endsWith('.ts') && file !== 'claude.ts' && /messages\s*\.\s*(parse|create|stream)\(/.test(read(`scripts/taxonomy/${file}`)),
    );
    expect(direct).toEqual([]);
  });

  it('the weekly workflow saves the answers even when a step fails or runs out of time', () => {
    const steps = read('.github/workflows/taxonomy.yml').split(/\n {6}- /);
    const saves = steps.filter((step) => step.includes('actions/cache/save'));
    expect(saves).toHaveLength(2);
    for (const step of saves) expect(step).toContain('always()');
    expect(steps.findIndex((step) => step.includes('actions/cache/restore'))).toBeLessThan(steps.findIndex((step) => step.includes('taxonomy:dishes')));
  });

  it('the weekly workflow carries the spend from run to run, and closes Gemini when it cannot read it', () => {
    const steps = read('.github/workflows/taxonomy.yml').split(/\n {6}- /);
    const at = (text: string) => steps.findIndex((step) => step.includes(text));
    const restore = at('name=ai-spend&');
    expect(restore).toBeGreaterThan(0);
    expect(restore).toBeLessThan(at('npm run taxonomy:dishes'));
    expect(steps[restore]).toContain('GEMINI_MONTHLY_CAP_USD=0');
    const keep = at('name: ai-spend');
    expect(keep).toBeGreaterThan(at('npm run taxonomy:photos'));
    // Kept whatever happens, except when the earlier spend was not read: it would erase the month.
    expect(steps[keep]).toContain("always() && steps.spend.outputs.known == 'true'");
    expect(steps[restore]).toContain('id: spend');
    expect(steps[keep]).toContain('.cache/taxonomy/ai-spend.jsonl');
  });
});
