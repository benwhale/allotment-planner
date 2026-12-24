// @vitest-environment node
import { execFile, execFileSync, spawn } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { browserTests, comment, unitTests } from './validate.mjs';

const [head, main] = ['a'.repeat(40), 'b'.repeat(40)];
const step = (name: string, more = {}) => ({ name, isPassed: true, seconds: 5, ...more });
const firstLine = (body: string) => body.split('\n')[0];

describe('what is posted on the pull request', () => {
  it('begins with a line that a merge can go by', () => {
    const body = comment({
      head,
      main,
      steps: [
        step('Privacy scan'),
        step('Browser tests', { seconds: 200, passed: 212, failed: [], shaky: [], skipped: [] }),
      ],
    });
    expect(firstLine(body)).toBe(`Validate: PASSED at ${head} with main ${main}`);
    expect(body).toContain('| Privacy scan | Passed | 5 s |');
    expect(body).toContain('| Browser tests | Passed, 212 tests | 3 min 20 s |');
    expect(body).not.toMatch(/Failed|second try|Skipped/);
  });

  it('says what failed, and leaves out what did not run because of it', () => {
    const failed = ['Pixel: plot.spec.ts:4 a bed is moved'];
    const skipped = ['Pixel: plot.spec.ts:9 a bed is turned'];
    const steps = [
      step('Privacy scan'),
      step('Browser tests', { isPassed: false, passed: 9, failed, shaky: [], skipped }),
    ];
    const body = comment({ head, main, steps });
    expect(firstLine(body)).toBe(`Validate: FAILED at ${head} with main ${main}`);
    expect(body).toContain('| Browser tests | Failed, 9 tests passed | 5 s |');
    expect(body).toContain('Failed:\n- `Pixel: plot.spec.ts:4 a bed is moved`');
    expect(body).not.toContain('a bed is turned');
  });

  it.each([
    ['shaky', /second try.*\n- `iPhone: sheet.spec.ts:80 a drag`/],
    ['skipped', /Skipped.*\n- `iPhone: sheet.spec.ts:80 a drag`/],
  ])('does not say that it passed with a %s test, and names it', (kind, list) => {
    const found = { passed: 9, [kind]: ['iPhone: sheet.spec.ts:80 a drag'] };
    const body = comment({ head, main, steps: [step('Browser tests', found)] });
    expect(body).toMatch(/^Validate: FAILED/);
    expect(body).toMatch(list);
  });
});

describe('reading the reports', () => {
  it('names the unit tests that failed or did not run', () => {
    const assertionResults = [
      { status: 'passed', fullName: 'a button is pressed' },
      { status: 'failed', fullName: 'a stamp is read' },
      { status: 'skipped', fullName: 'a row is long' },
      { status: 'todo', fullName: 'a row is short' },
    ];
    const name = '/tmp/validate-x/app/src/ui/kit.test.tsx';
    expect(unitTests({ testResults: [{ name, assertionResults }] })).toEqual({
      passed: 1,
      failed: ['src/ui/kit.test.tsx a stamp is read'],
      shaky: [],
      skipped: ['src/ui/kit.test.tsx a row is long', 'src/ui/kit.test.tsx a row is short'],
    });
  });

  it('counts the browser tests on each phone, in groups or not', () => {
    const spec = (title: string, ...status: string[]) => ({
      file: 'plot.spec.ts',
      line: 4,
      title,
      tests: status.map((s, i) => ({ projectName: ['iPhone', 'Pixel'][i], status: s })),
    });
    const suites = [
      {
        specs: [spec('one', 'expected', 'flaky')],
        suites: [{ specs: [spec('two', 'unexpected', 'expected'), spec('three', 'skipped')] }],
      },
    ];
    expect(browserTests({ suites })).toEqual({
      passed: 3,
      failed: ['iPhone: plot.spec.ts:4 two'],
      shaky: ['Pixel: plot.spec.ts:4 one'],
      skipped: ['iPhone: plot.spec.ts:4 three'],
    });
  });

  it('has nothing to say of a report that was never written', () => {
    const nothing = { passed: 0, failed: [], shaky: [], skipped: [] };
    expect(unitTests(undefined)).toEqual(nothing);
    expect(browserTests(undefined)).toEqual(nothing);
  });
});

/**
 * The whole command, on a small repository of its own. Scripts stand in for npm and gh: they write
 * down how they were called, and then do what the test has put in a file with the name of the step.
 */
describe('a run', () => {
  vi.setConfig({ testTimeout: 30_000 });
  const script = join(import.meta.dirname, 'validate.mjs');
  let base: string;
  beforeAll(() => {
    base = mkdtempSync(join(tmpdir(), 'validate-test-'));
  });
  afterAll(() => rmSync(base, { recursive: true }));

  const unitReport = (...status: string[]) => {
    const assertionResults = status.map((s) => ({ status: s, fullName: `a ${s} test` }));
    const testResults = [{ name: 'src/a.test.ts', assertionResults }];
    return `echo '${JSON.stringify({ testResults })}' > "$UNIT_REPORT"`;
  };
  const browserReport = (...status: string[]) => {
    const tests = status.map((s) => ({ projectName: 'Pixel', status: s }));
    const suites = [{ specs: [{ file: 'a.spec.ts', line: 1, title: 'a test', tests }] }];
    return `echo '${JSON.stringify({ suites })}' > "$PLAYWRIGHT_JSON_OUTPUT_FILE"`;
  };

  /** Pull request 7 adds one file, and main has got another since. */
  function project({ check = unitReport('passed'), e2e = browserReport('expected') } = {}) {
    const root = mkdtempSync(join(base, 'project-'));
    const at = (...names: string[]) => join(root, ...names);
    const read = (name: string) => (existsSync(at(name)) ? readFileSync(at(name), 'utf8') : '');
    const env = {
      ...process.env,
      PATH: `${at('bin')}:${process.env.PATH}`,
      TMPDIR: at('tmp'),
      STAND_IN: root,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
    };
    const git = (...args: string[]) => {
      const as = ['-c', 'user.name=Test', '-c', 'user.email=test@example.org'];
      return execFileSync('git', [...as, ...args], {
        cwd: at('app'),
        env,
        encoding: 'utf8',
      }).trim();
    };
    const commit = (file: string, text: string) => {
      writeFileSync(at('app', file), text);
      git('add', '-A');
      git('commit', '-q', '-m', file);
      return git('rev-parse', 'HEAD');
    };
    const executable = (file: string, text: string) => {
      writeFileSync(file, `#!/bin/sh\n${text}\n`);
      chmodSync(file, 0o755);
    };

    for (const name of ['app/scripts', 'bin', 'tmp']) mkdirSync(at(name), { recursive: true });
    executable(
      at('bin/npm'),
      `echo "$1 $2" >> "$STAND_IN/npm-calls"
       [ "$2" = e2e ] && echo "$*" >> "$STAND_IN/browser-calls"
       for last; do :; done
       UNIT_REPORT=\${last#--outputFile.json=}
       if [ -f "$STAND_IN/on-$2" ]; then . "$STAND_IN/on-$2"; fi`,
    );
    executable(
      at('bin/gh'),
      `echo "$2 $3 $4" >> "$STAND_IN/gh-calls"
       case "$2" in
         */pulls/7) cat "$STAND_IN/pull.json" ;;
         */comments\\?*) cat "$STAND_IN/comments.json" ;;
         *) for last; do :; done; echo "$last" > "$STAND_IN/posted"
            echo '{ "html_url": "https://example.org/comment" }' ;;
       esac`,
    );
    writeFileSync(
      at('on-check'),
      `ls > "$STAND_IN/files"; echo "CI=$CI" > "$STAND_IN/env"\n${check}`,
    );
    writeFileSync(at('on-e2e'), e2e);
    const here = { ref: 'feature', repo: { full_name: 'somebody/app' } };
    writeFileSync(at('pull.json'), JSON.stringify({ head: here, base: here }));
    writeFileSync(at('comments.json'), '[]');

    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', at('origin')], { env });
    execFileSync('git', ['init', '-q', '-b', 'main', at('app')], { env });
    git('remote', 'add', 'origin', at('origin'));
    executable(at('app/scripts/get-webkit.sh'), '');
    const first = commit('shared.txt', 'one');
    git('switch', '-q', '-c', 'feature');
    const head = commit('from-the-pull-request.txt', 'new');
    git('push', '-q', 'origin', 'feature');
    // GitHub's own copy of the branch lags behind it for a moment after a push.
    git('push', '-q', 'origin', `${first}:refs/pull/7/head`);
    git('switch', '-q', 'main');
    const main = commit('from-main.txt', 'newer');
    git('push', '-q', 'origin', 'main');
    git('reset', '-q', '--hard', first);

    return { at, read, env, git, commit, head, main };
  }
  type Project = ReturnType<typeof project>;

  const start = ({ at, env }: Project, ...args: string[]) =>
    spawn(process.execPath, [script, ...args], { cwd: at('app'), env, stdio: 'ignore' });
  const validate = ({ at, env }: Project, ...args: string[]) =>
    new Promise<{ code: number; printed: string }>((resolve) => {
      execFile(process.execPath, [script, ...args], { cwd: at('app'), env }, (error, out, err) =>
        resolve({ code: error ? Number(error.code) : 0, printed: out + err }),
      );
    });
  /** Nothing of the run is left, and the repository is as it was. */
  const expectNoTrace = ({ at, git }: Project) => {
    expect(readdirSync(at('tmp'))).toEqual([]);
    expect(git('worktree', 'list').split('\n')).toHaveLength(1);
    expect(existsSync(at('app/.git/FETCH_HEAD'))).toBe(false);
  };

  it('tests the pull request merged with the latest main, and posts that it passed', async () => {
    const p = project();
    const { code, printed } = await validate(p, '7');
    expect(printed).toContain('Posted: https://example.org/comment');
    expect(code).toBe(0);
    expect(p.read('npm-calls').trim().split('\n')).toEqual([
      'ci --prefer-offline',
      'run privacy',
      'run check',
      'run e2e',
      'run e2e',
    ]);
    // One of the browser tests measures time. It is left for the end, and then runs on its own.
    const [others, alone] = p.read('browser-calls').split('\n');
    expect(others).toMatch(/ --grep-invert map-frames\.spec\.ts$/);
    expect(alone).toMatch(/ --workers 1 map-frames\.spec\.ts$/);
    expect(p.read('files').split('\n')).toEqual(
      expect.arrayContaining(['from-main.txt', 'from-the-pull-request.txt']),
    );
    expect(p.read('env')).toBe('CI=true\n');
    expect(firstLine(p.read('posted'))).toBe(
      `body=Validate: PASSED at ${p.head} with main ${p.main}`,
    );
    expect(p.read('gh-calls')).toContain('/issues/7/comments -f');
    expectNoTrace(p);
  });

  it('replaces the result of an earlier run', async () => {
    const p = project();
    const comments = [
      { id: 1, body: 'Independent review: APPROVED' },
      { id: 2, body: 'Validate: FAILED at …' },
    ];
    writeFileSync(p.at('comments.json'), JSON.stringify(comments));
    await validate(p, '7');
    expect(p.read('gh-calls')).toContain('/issues/comments/2 -X PATCH');
  });

  it.each<[string, Parameters<typeof project>[0]]>([
    ['a step fails', { check: `${unitReport('passed', 'failed')}; exit 1` }],
    ['a browser test needs a second try', { e2e: browserReport('expected', 'flaky') }],
    ['a unit test is skipped', { check: unitReport('passed', 'skipped') }],
    ['a report is missing', { e2e: 'true' }],
  ])('ends with an error when %s, and keeps what was printed', async (_, steps) => {
    const p = project(steps);
    const { code, printed } = await validate(p, '7');
    expect(code).toBe(1);
    expect(p.read('posted')).toMatch(/^body=Validate: FAILED at /);
    const log = /What it printed is in (.*)/.exec(printed)?.[1] ?? '';
    expect(existsSync(log)).toBe(true);
    expect(existsSync(join(log, '../app'))).toBe(false);
    expect(p.git('worktree', 'list').split('\n')).toHaveLength(1);
  });

  it('keeps what was on the page in both runs of the browser tests', async () => {
    // As Playwright does, each empties the folder that it is given first.
    const p = project({
      e2e: `${browserReport('flaky')}
            while [ "$1" != --output ]; do shift; done
            rm -rf "$2"; mkdir -p "$2"; echo page > "$2/page.md"`,
    });
    const { printed } = await validate(p, '7');
    const log = /What it printed is in (.*)/.exec(printed)?.[1] ?? '';
    const kept = join(log, '../test-results');
    expect(readdirSync(kept, { recursive: true }).toSorted()).toEqual([
      'browser',
      'browser/page.md',
      'speed',
      'speed/page.md',
    ]);
  });

  it('stops at the step that fails', async () => {
    const p = project({ check: 'exit 1' });
    await validate(p, '7');
    expect(p.read('npm-calls')).not.toContain('e2e');
  });

  it('ends with an error when main has moved on meanwhile', async () => {
    const p = project({
      e2e: `${browserReport('expected')}; git push -q origin HEAD:refs/heads/main`,
    });
    const { code, printed } = await validate(p, '7');
    expect(printed).toContain('Main has moved on');
    expect(code).toBe(1);
  });

  it('says where the pull request clashes with main, and posts nothing', async () => {
    const p = project();
    p.git('switch', '-q', 'feature');
    p.commit('from-main.txt', 'something else');
    p.git('push', '-q', 'origin', 'feature');
    const { code, printed } = await validate(p, '7');
    expect(printed).toContain('This clashes with main in:\nfrom-main.txt\n');
    expect(code).toBe(1);
    expect(p.read('posted')).toBe('');
    expectNoTrace(p);
  });

  it('does not run code from a fork', async () => {
    const p = project();
    const [head, base] = ['someone-else/app', 'somebody/app'].map((full_name) => ({
      repo: { full_name },
    }));
    writeFileSync(p.at('pull.json'), JSON.stringify({ head, base }));
    const { code } = await validate(p, '7');
    expect(code).toBe(1);
    expect(p.read('npm-calls')).toBe('');
  });

  it('tests what is committed here without a number, and posts nothing', async () => {
    const p = project();
    writeFileSync(p.at('app/shared.txt'), 'unfinished');
    const { code, printed } = await validate(p);
    expect(printed).toContain('Only what is committed is tested');
    expect(printed).toContain(`HEAD at ${p.git('rev-parse', 'HEAD')}`);
    expect(code).toBe(0);
    expect(p.read('gh-calls')).toBe('');
    expect(readFileSync(p.at('app/shared.txt'), 'utf8')).toBe('unfinished');
    expectNoTrace(p);
  });

  it('lets a step close what it has started when it is stopped, and leaves nothing behind', async () => {
    const p = project({
      e2e: `trap 'echo yes > "$STAND_IN/closed"; exit 130' INT
            echo yes > "$STAND_IN/started"
            while :; do sleep 0.05; done`,
    });
    const run = start(p, '7');
    const code = new Promise((resolve) => run.on('exit', resolve));
    await vi.waitFor(() => expect(p.read('started')).toBe('yes\n'), 20_000);
    run.kill('SIGTERM');
    expect(await code).toBe(1);
    expect(p.read('closed')).toBe('yes\n');
    expect(p.read('posted')).toBe('');
    expectNoTrace(p);
  });

  it('knows a wrong number when it sees one', async () => {
    const p = project();
    const { code, printed } = await validate(p, 'main');
    expect(printed).toBe('Give the number of a pull request, or nothing.\n');
    expect(code).toBe(1);
  });
});
