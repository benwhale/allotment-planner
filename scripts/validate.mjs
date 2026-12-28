// Runs everything that a merge must not break, on what main will be after it: a pull request as it
// is on GitHub, merged with the latest main, in a clean folder of its own.
//
//   npm run validate -- 52     tests pull request 52, and posts the result on it
//   npm run validate           tests what is committed here, and posts nothing
//
// It takes about six minutes, and leaves pictures of the key screens in screenshots/. It ends with an
// error unless every test ran and passed at the first try and main is still what it was, so that a
// merge can follow it with `&&`: docs/04-build-plan.md section 2.2.
import { execFileSync, spawn } from 'node:child_process';
import {
  closeSync,
  cpSync,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const git = (...args) => run('git', ...args);
const github = (path, ...args) =>
  JSON.parse(run('gh', 'api', `repos/{owner}/{repo}/${path}`, ...args));

// ── What is tested ───────────────────────────────────────────────────────────

/** It measures time, and any other test beside it would slow it down. */
export const speedTest = 'map-frames.spec.ts';

/**
 * One more try, to tell a real fault from a hiccup. What needed it is listed as shaky. Each run
 * empties its folder first, so each has one of its own.
 */
const browserStep = (name, id, { port, work }, options) => ({
  name,
  command: `npm run e2e -- --trace off --forbid-only --retries 1 --max-failures 10 --reporter line,json --output test-results/${id} ${options}`,
  env: { PORT: String(port), PLAYWRIGHT_JSON_OUTPUT_FILE: join(work, `${id}.json`) },
  report: () => browserTests(readJson(join(work, `${id}.json`))),
});

const stepsFor = (place) => [
  { name: 'Packages', command: 'npm ci --prefer-offline --no-audit --no-fund' },
  // Cloud sandboxes come without the browser of the iPhone tests. A laptop gets its own once.
  ...(existsSync('/opt/pw-browsers')
    ? [{ name: 'Browser of the iPhone tests', command: 'scripts/get-webkit.sh' }]
    : []),
  { name: 'Privacy scan', command: 'npm run privacy' },
  {
    name: 'Format, types and unit tests',
    // The options go to Vitest, which comes last in `check`.
    command: `npm run check -- --reporter=default --reporter=json --outputFile.json=${join(place.work, 'unit.json')}`,
    report: () => unitTests(readJson(join(place.work, 'unit.json'))),
  },
  browserStep(
    'Build and browser tests on both phones',
    'browser',
    place,
    `--workers ${Math.min(4, availableParallelism())} --grep-invert ${speedTest}`,
  ),
  browserStep('Speed of the map, on its own', 'speed', place, `--workers 1 ${speedTest}`),
];

/** Undefined when the step did not get as far as writing it. */
export const readJson = (file) =>
  existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;

/**
 * @param {{
 *   testResults?: { name: string, assertionResults: { status: string, fullName: string }[] }[],
 * }} [report] Vitest's
 */
export function unitTests({ testResults = [] } = {}) {
  const all = testResults.flatMap(({ name, assertionResults }) =>
    assertionResults.map(({ fullName, status }) => ({
      name: `${name.replace(/^.*\/(?=(?:src|scripts)\/)/, '')} ${fullName}`,
      status,
    })),
  );
  const ran = ['passed', 'failed'];
  return {
    passed: all.filter((t) => t.status === 'passed').length,
    failed: all.filter((t) => t.status === 'failed').map((t) => t.name),
    shaky: [],
    skipped: all.filter((t) => !ran.includes(t.status)).map((t) => t.name),
  };
}

/**
 * @typedef {{ projectName?: string, status: string, results?: { duration: number }[] }} Result
 * @typedef {{ file: string, line: number, title: string, tests: Result[] }} Spec
 * @typedef {{ specs?: Spec[], suites?: Suite[] }} Suite
 * @param {{ suites?: Suite[] }} [report] Playwright's
 */
export function allTests({ suites = [] } = {}) {
  const inSuite = (/** @type {Suite} */ suite) => [
    ...(suite.suites ?? []).flatMap(inSuite),
    ...(suite.specs ?? []).flatMap(({ file, line, title, tests }) =>
      tests.map(({ projectName, status, results = [] }) => ({
        phone: projectName,
        file,
        line,
        title,
        status,
        /** Of its longest try. */
        seconds: Math.round(Math.max(0, ...results.map((r) => r.duration)) / 100) / 10,
      })),
    ),
  ];
  return suites.flatMap(inSuite);
}

/** @param {{ suites?: Suite[] }} [report] Playwright's */
export function browserTests(report) {
  const all = allTests(report);
  const named = (status) =>
    all
      .filter((t) => t.status === status)
      .map(({ phone, file, line, title }) => `${phone}: ${file}:${line} ${title}`);
  return {
    passed: named('expected').length + named('flaky').length,
    failed: named('unexpected'),
    shaky: named('flaky'),
    skipped: named('skipped'),
  };
}

// ── The result ───────────────────────────────────────────────────────────────

const inWords = (seconds) =>
  seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;

/** Whether a step leaves nothing to look into. */
const isClean = ({ isPassed, shaky = [], skipped = [] }) =>
  isPassed && shaky.length === 0 && skipped.length === 0;

/** What there is to look into, by name. */
function findings(steps) {
  const list = (title, names) =>
    names.length > 0 ? [title, ...names.map((name) => `- \`${name}\``), ''] : [];
  return [
    ...list(
      'Failed:',
      steps.flatMap((s) => s.failed ?? []),
    ),
    ...list(
      'Needed a second try. The pull request waits until the cause is known:',
      steps.flatMap((s) => s.shaky ?? []),
    ),
    ...list(
      'Skipped. The pull request waits until they run:',
      // After a failure the rest does not run, and that says nothing.
      steps.flatMap((s) => (s.isPassed ? (s.skipped ?? []) : [])),
    ),
  ];
}

/** The comment on the pull request. Its first line is what a merge looks for. */
export function comment({ head, main, steps }) {
  return [
    `Validate: ${steps.every(isClean) ? 'PASSED' : 'FAILED'} at ${head} with main ${main}`,
    '',
    '| | | |',
    '|---|---|---|',
    ...steps.map(({ name, isPassed, seconds, passed }) => {
      const result = isPassed ? 'Passed' : 'Failed';
      const tests = passed ? `, ${passed} tests${isPassed ? '' : ' passed'}` : '';
      return `| ${name} | ${result}${tests} | ${inWords(seconds)} |`;
    }),
    '',
    ...findings(steps),
    'Tested as main will be after the merge, in a clean folder.',
    '',
    '---',
    '_Generated by [Claude Code](https://claude.ai/code)_',
  ].join('\n');
}

/** Each pull request has one such comment, which always holds the latest result. */
function post(number, body) {
  const earlier = github(`issues/${number}/comments?per_page=100`).find((c) =>
    c.body.startsWith('Validate: '),
  );
  const { html_url } = earlier
    ? github(`issues/comments/${earlier.id}`, '-X', 'PATCH', '-f', `body=${body}`)
    : github(`issues/${number}/comments`, '-f', `body=${body}`);
  return html_url;
}

// ── Running it ───────────────────────────────────────────────────────────────

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** The commit that a branch or a pull request stands at on GitHub. */
const shaOf = (ref) => git('ls-remote', 'origin', ref).split('\t')[0];

/** Gets that commit by its own name: FETCH_HEAD may be that of another run in the same repository. */
function fetched(ref) {
  const sha = shaOf(ref);
  if (!sha) throw new Error(`GitHub has no ${ref}.`);
  git('fetch', '-q', '--no-write-fetch-head', 'origin', sha);
  return sha;
}

async function main() {
  const number = process.argv[2];
  if (number !== undefined && !/^\d+$/.test(number)) {
    throw new Error('Give the number of a pull request, or nothing.');
  }
  let branch;
  if (number) {
    const { head, base } = github(`pulls/${number}`);
    if (head.repo?.full_name !== base.repo.full_name) {
      throw new Error('This comes from a fork, and its code would run with your access to GitHub.');
    }
    branch = head.ref;
  } else if (git('status', '--porcelain')) {
    console.log('Only what is committed is tested, and there are changes here that are not.');
  }
  const mainSha = fetched('refs/heads/main');
  // Not `refs/pull/<n>/head`, which stays at the commit before for some seconds after a push.
  const head = branch ? fetched(`refs/heads/${branch}`) : git('rev-parse', 'HEAD');

  const work = mkdtempSync(join(tmpdir(), 'validate-'));
  const folder = join(work, 'app');
  /** Whether there is something in the logs to look into. */
  let isKept = false;
  let isStopped = false;
  let child;

  /** To the command that runs, and to everything that it has started. */
  const send = (signal) => {
    try {
      if (child) process.kill(-child.pid, signal);
    } catch {
      // It has ended by itself.
    }
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      isStopped = true;
      send('SIGINT'); // the only one on which Playwright closes the app's server
      setTimeout(send, 30_000, 'SIGKILL');
    });
  }

  const cleanUp = () => {
    send('SIGKILL');
    rmSync(isKept ? folder : work, { recursive: true, force: true, maxRetries: 10 });
    try {
      git('worktree', 'remove', '--force', folder);
    } catch {
      // It was never made.
    }
  };

  /** Saves something from the clean folder before that goes. */
  const keep = (name, to) => {
    const from = join(folder, name);
    if (existsSync(from)) cpSync(from, join(to, name), { recursive: true });
  };

  /** Runs a command in the clean folder. What it prints goes to a file. */
  const perform = ({ command, env }, log) =>
    new Promise((resolve) => {
      const out = openSync(log, 'w');
      child = spawn(command, {
        cwd: folder,
        shell: true,
        detached: true, // so that all that it has started can be stopped with it
        // CI makes Vitest fail on a snapshot that nobody has committed, where it would write one.
        env: { ...process.env, CI: 'true', NO_COLOR: '1', ...env },
        stdio: ['ignore', out, out],
      });
      closeSync(out);
      child.on('close', (code) => resolve(code === 0));
    });

  try {
    git('worktree', 'add', '-q', '--detach', folder, head);
    try {
      const as = ['-c', 'user.name=validate', '-c', 'user.email=validate@localhost'];
      const plain = ['-c', 'commit.gpgsign=false', '-c', 'rerere.enabled=false'];
      git('-C', folder, ...as, ...plain, 'merge', '-q', '--no-edit', mainSha);
    } catch (error) {
      const files = git('-C', folder, 'diff', '--name-only', '--diff-filter=U');
      throw new Error(
        `This clashes with main in:\n${files || error.message}\nMerge main in first.`,
      );
    }
    console.log(`${number ? `Pull request ${number}` : 'HEAD'} at ${head}, with main ${mainSha}`);

    const plan = stepsFor({ port: await freePort(), work });
    const steps = [];
    for (const [i, { name, report, ...step }] of plan.entries()) {
      const log = join(work, `${i + 1}.log`);
      const start = Date.now();
      const hasSucceeded = !isStopped && (await perform(step, log));
      if (isStopped) throw new Error('Stopped.');
      const tests = report?.();
      const result = {
        name,
        // Without a report, nobody knows what ran.
        isPassed: hasSucceeded && tests?.passed !== 0,
        seconds: Math.round((Date.now() - start) / 1000),
        ...tests,
      };
      steps.push(result);
      console.log(`${result.isPassed ? '✓' : '✗'} ${name}, ${inWords(result.seconds)}`);
      if (!isClean(result)) {
        isKept = true;
        console.log(`What it printed is in ${log}`);
      }
      if (result.isPassed) continue;
      const printed = stripVTControlCharacters(readFileSync(log, 'utf8')).trimEnd();
      console.log(printed.split('\n').slice(-60).join('\n'));
      break;
    }

    keep('screenshots', '.');
    if (isKept) keep('test-results', work); // what was on the page when a browser test failed
    const body = comment({ head, main: mainSha, steps });
    console.log(number ? `Posted: ${post(number, body)}` : 'Not posted, without a pull request.');
    console.log(findings(steps).join('\n'));
    const isLatest = shaOf('refs/heads/main') === mainSha;
    if (!isLatest) console.log('Main has moved on meanwhile. Run this again before merging.');
    return isLatest && steps.every(isClean);
  } finally {
    cleanUp();
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  main().then(
    (isGood) => process.exit(isGood ? 0 : 1),
    (error) => {
      console.error(error.message);
      process.exit(1);
    },
  );
}
