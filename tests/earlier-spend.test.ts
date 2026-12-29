import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SpendLedger } from '../scripts/taxonomy/spend';

/** On Windows plain `bash` may be WSL's, which has other paths: Git's. */
const BASH = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const usable = spawnSync(BASH, ['-c', 'command -v jq']).status === 0;
const RUN_CAP = 2.5;
const MONTHLY_CAP = 10;

interface Artifact {
  id: number;
  name: string;
  expired: boolean;
  created_at: string;
  workflow_run: { id: number; head_branch: string; head_repository_id: number; repository_id: number };
}

/** GitHub's side: the artifacts, each with its ledger. Kept in files that a stand-in for `gh` serves. */
let github: string;
let artifacts: Artifact[];

const FAKES = {
  // `gh api --paginate <list url>` prints one JSON per page, here one artifact each; `gh api <zip url>` the file.
  gh: `#!/bin/bash
for url; do :; done
echo "$url" >> "$FAKE_GITHUB/calls"
[ ! -e "$FAKE_GITHUB/down" ] || { echo 'HTTP 502' >&2; exit 1; }
case "$url" in
  */zip) id=\${url%/zip}; cat "$FAKE_GITHUB/\${id##*/}.jsonl" ;;
  *) name=\${url##*name=}; name=\${name%%&*}; jq -c --arg name "$name" '(map(select(.name == $name)) | .[] | {artifacts: [.]}), {artifacts: []}' "$FAKE_GITHUB/artifacts.json" ;;
esac
`,
  // The stand-in's files are not compressed.
  unzip: `#!/bin/bash
cp "$2" "$4/ai-spend.jsonl"
`,
};

beforeEach(() => {
  github = mkdtempSync(join(tmpdir(), 'github-'));
  artifacts = [];
  mkdirSync(join(github, 'bin'));
  for (const [name, script] of Object.entries(FAKES)) {
    writeFileSync(join(github, 'bin', name), script);
    chmodSync(join(github, 'bin', name), 0o755);
  }
});
afterEach(() => rmSync(github, { recursive: true, force: true }));

function upload(name: string, ledger: string, workflow_run: Partial<Artifact['workflow_run']> = {}) {
  const id = artifacts.length + 1;
  const run = { id: 100 + id, head_branch: 'main', head_repository_id: 1, repository_id: 1, ...workflow_run };
  artifacts.push({ id, name, expired: false, created_at: new Date(id * 60_000).toISOString(), workflow_run: run });
  writeFileSync(join(github, `${id}.jsonl`), ledger);
}

/** The steps before "Dishes" on a new machine. `reserved` is what the workflow uploads before Gemini opens. */
function start(run: string, attempt = 1) {
  const machine = mkdtempSync(join(github, 'machine-'));
  writeFileSync(join(github, 'artifacts.json'), JSON.stringify(artifacts));
  const env = {
    ...process.env,
    FAKE_GITHUB: github,
    GITHUB_REPOSITORY: 'o/r',
    GITHUB_RUN_ID: run,
    GITHUB_RUN_ATTEMPT: String(attempt),
    GITHUB_OUTPUT: 'output',
    RUNNER_TEMP: '.',
    GEMINI_RUN_CAP_USD: String(RUN_CAP),
  };
  const script = join(process.cwd(), 'scripts/taxonomy/earlier-spend.sh').replaceAll('\\', '/');
  const { status, stdout, stderr } = spawnSync(BASH, ['-c', 'PATH="$(cd "$FAKE_GITHUB/bin" && pwd):$PATH"; export PATH; . "$0"', script], {
    cwd: machine,
    env,
    encoding: 'utf8',
  });
  const read = (file: string) => {
    try {
      return readFileSync(join(machine, file), 'utf8');
    } catch {
      return null;
    }
  };
  const path = join(machine, '.cache/taxonomy/ai-spend.jsonl');
  return {
    status,
    log: stdout + stderr,
    open: read('output') === 'known=true\n' && attempt === 1,
    reserved: () => read('ai-spend.jsonl')!,
    ledger: new SpendLedger(path, Date.now, run),
    figures: () => readFileSync(path, 'utf8'),
  };
}

/** Spends all it may, as GeminiFallback does: until a cap is reached. */
function spendAll({ ledger, open }: ReturnType<typeof start>): number {
  let usd = 0;
  while (open && ledger.spent('gemini').month < MONTHLY_CAP && ledger.spent('gemini').run < RUN_CAP) {
    ledger.record('gemini', 'gemini-x', 0.5);
    usd += 0.5;
  }
  return usd;
}

// CI always runs them; a PC without jq does not.
describe.skipIf(!usable && !process.env.CI)('the spend carried from one weekly run to the next', () => {
  it('holds the monthly cap when no run manages to leave its figures', () => {
    let spent = 0;
    for (let run = 1; run <= 6; run++) {
      const machine = start(String(run));
      expect(machine.status, machine.log).toBe(0);
      if (machine.open) upload('ai-spend-reserved', machine.reserved());
      spent += spendAll(machine);
    }
    expect(spent).toBe(MONTHLY_CAP);
  }, 60_000);

  it('counts the real figures, not the reservation, once they arrive', () => {
    const first = start('1');
    upload('ai-spend-reserved', first.reserved());
    first.ledger.record('gemini', 'gemini-x', 0.25);
    upload('ai-spend', first.figures());
    const second = start('2');
    expect(second.open).toBe(true);
    expect(second.ledger.spent('gemini')).toEqual({ month: 0.25, run: 0 });
  }, 60_000);

  it('a run that paid nothing leaves an empty ledger to take the place of its reservation', () => {
    const first = start('1');
    expect(first.figures()).toBe('');
    upload('ai-spend-reserved', first.reserved());
    upload('ai-spend', first.figures());
    expect(start('2').ledger.spent('gemini').month).toBe(0);
  }, 60_000);

  it('"Re-run all jobs" hides what the first attempt left: Gemini stays closed and its whole cap is counted, once', () => {
    upload('ai-spend-reserved', start('1').reserved());
    for (const attempt of [2, 3]) {
      artifacts = [];
      const again = start('1', attempt);
      expect([again.status, again.open], again.log).toEqual([0, false]);
      // What it uploads at the start already has it, and so has what it uploads at the end.
      expect(again.reserved()).toBe(again.figures());
      upload('ai-spend-reserved', again.reserved(), { id: 1 });
      expect(start('2').ledger.spent('gemini')).toEqual({ month: RUN_CAP, run: 0 });
    }
  }, 60_000);

  it('"Re-run failed jobs" keeps them: the figures of the first attempt count, whether it finished or not', () => {
    const first = start('1');
    upload('ai-spend-reserved', first.reserved(), { id: 1 });
    expect(start('1', 2).ledger.spent('gemini').month).toBe(RUN_CAP);
    // One that spent nothing has no row of its own to be known by.
    upload('ai-spend', first.figures(), { id: 1 });
    const again = start('1', 2);
    expect(again.open).toBe(false);
    expect(again.ledger.spent('gemini').month).toBe(0);
  }, 60_000);

  it('fails, with nothing to reserve, when GitHub does not answer', () => {
    writeFileSync(join(github, 'down'), '');
    const machine = start('1');
    expect(machine.status).not.toBe(0);
    expect(machine.open).toBe(false);
    expect(machine.log).toContain('::warning::');
  }, 60_000);

  it('takes the newest of every page, and none from another branch or a fork', () => {
    const row = (usd: number) => JSON.stringify({ t: new Date().toISOString(), app: 'antojo', k: 'gemini', model: 'gemini-x', usd, run: 'x' }) + '\n';
    upload('ai-spend', row(1));
    upload('ai-spend', row(2));
    upload('ai-spend', row(0), { head_branch: 'feat/x' });
    upload('ai-spend', row(0), { head_repository_id: 2 });
    expect(start('1').ledger.spent('gemini').month).toBe(2);
    const lists = readFileSync(join(github, 'calls'), 'utf8')
      .split('\n')
      .filter((url) => url.includes('?'));
    expect(lists.map((url) => /name=([^&]+)/.exec(url)?.[1])).toEqual(['ai-spend', 'ai-spend-reserved']);
  }, 60_000);
});
