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

  it('the weekly workflow opens Gemini only once its spend is reserved, and keeps the real figures after the last commit', () => {
    const steps = read('.github/workflows/taxonomy.yml').split(/\n {6}(?:# .*\n {6})*- /);
    const at = (text: string) => {
      const found = steps.flatMap((step, index) => (step.includes(text) ? [index] : []));
      expect(found, text).toHaveLength(1);
      return found[0];
    };
    const order = [
      at('earlier-spend.sh'),
      at('name: ai-spend-reserved\n'),
      at('npm run taxonomy:dishes'),
      at('npm run taxonomy:photos'),
      at('name: Save the photos of an unfinished slice'),
      at('name: ai-spend\n'),
    ];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const [spend, reserve, dishes, photos, , keep] = order.map((index) => steps[index]);
    expect(spend).toContain('id: spend');
    expect(reserve).toContain('id: reserve');
    expect(reserve).toContain("if: steps.spend.outputs.known == 'true'");
    for (const step of [dishes, photos]) expect(step).toContain("GEMINI_MONTHLY_CAP_USD: ${{ steps.reserve.outcome == 'success' && github.run_attempt == 1 && '10' || '0' }}");
    expect(keep).toContain("if: always() && steps.spend.outputs.known == 'true'");
    expect(keep).toContain('path: .cache/taxonomy/ai-spend.jsonl');
  });
});
