// Runs everything that a merge must not break, on what main will be after it: a pull request as it
// is on GitHub, merged with the latest main, in a clean folder of its own.
//
//   npm run validate -- 52     tests pull request 52, and posts the result on it
//   npm run validate           tests what is committed here, and posts nothing
//
// It takes about four minutes, and leaves pictures of the key screens in screenshots/. It ends with an
// error unless everything passed at the first try and main is still what it was, so that a merge can
// follow it with `&&`: docs/04-build-plan.md section 2.2.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const git = (...args) => run('git', ...args);
const github = (path, ...args) =>
  JSON.parse(run('gh', 'api', `repos/{owner}/{repo}/${path}`, ...args));

// ── What is tested ───────────────────────────────────────────────────────────

const stepsFor = ({ port, unitReport, browserReport }) => [
  { name: 'Packages', command: 'npm ci --prefer-offline --no-audit --no-fund' },
  // Cloud sandboxes come without the browser of the iPhone tests. A laptop gets its own once.
  ...(existsSync('/opt/pw-browsers')
    ? [{ name: 'Browser of the iPhone tests', command: 'scripts/get-webkit.sh' }]
    : []),
  { name: 'Privacy scan', command: 'npm run privacy' },
  {
    name: 'Format, types and unit tests',
    // The options go to Vitest, which comes last in `check`.
    command: `npm run check -- --reporter=default --reporter=json --outputFile.json=${unitReport}`,
    report: () => unitTests(readJson(unitReport)),
  },
  {
    name: 'Build and browser tests on both phones',
    // One more try, to tell a real fault from a hiccup. What needed it is listed as shaky.
    command: `npm run e2e -- --trace off --forbid-only --retries 1 --max-failures 10 --reporter line,json --workers ${Math.min(4, availableParallelism())}`,
    env: { PORT: String(port), PLAYWRIGHT_JSON_OUTPUT_FILE: browserReport },
    report: () => browserTests(readJson(browserReport)),
  },
];

/** Undefined when the step did not get as far as writing it. */
const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined);

/**
 * @param {{
 *   numPassedTests?: number,
 *   testResults?: { name: string, assertionResults: { status: string, fullName: string }[] }[],
 * }} [report] Vitest's
 */
export function unitTests({ numPassedTests = 0, testResults = [] } = {}) {
  const failed = testResults.flatMap(({ name, assertionResults }) =>
    assertionResults
      .filter(({ status }) => status === 'failed')
      .map(({ fullName }) => `${name.replace(/^.*\/(?=(?:src|scripts)\/)/, '')} ${fullName}`),
  );
  return { passed: numPassedTests, failed, shaky: [] };
}

/**
 * @typedef {{ projectName?: string, status: string }} Result
 * @typedef {{ file: string, line: number, title: string, tests: Result[] }} Spec
 * @typedef {{ specs?: Spec[], suites?: Suite[] }} Suite
 * @param {{ suites?: Suite[] }} [report] Playwright's
 */
export function browserTests({ suites = [] } = {}) {
  /** @returns {{ name: string, status: string }[]} */
  const inSuite = (/** @type {Suite} */ suite) => [
    ...(suite.suites ?? []).flatMap(inSuite),
    ...(suite.specs ?? []).flatMap(({ file, line, title, tests }) =>
      tests.map((test) => ({
        name: `${test.projectName}: ${file}:${line} ${title}`,
        status: test.status,
      })),
    ),
  ];
  const all = suites.flatMap(inSuite);
  const named = (status) => all.filter((t) => t.status === status).map((t) => t.name);
  return {
    passed: named('expected').length + named('flaky').length,
    failed: named('unexpected'),
    shaky: named('flaky'),
  };
}

// ── The result ───────────────────────────────────────────────────────────────

const inWords = (seconds) =>
  seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;

/** The comment on the pull request. Its first line is what a merge looks for. */
export function comment({ head, main, steps }) {
  const isPassed = steps.every((step) => step.isPassed);
  const list = (title, names) =>
    names.length > 0 ? [title, ...names.map((name) => `- \`${name}\``), ''] : [];
  return [
    `Validate: ${isPassed ? 'PASSED' : 'FAILED'} at ${head} with main ${main}`,
    '',
    '| | | |',
    '|---|---|---|',
    ...steps.map(({ name, isPassed, seconds, passed }) => {
      const result = isPassed ? 'Passed' : 'Failed';
      return `| ${name} | ${passed ? `${result}, ${passed} tests` : result} | ${inWords(seconds)} |`;
    }),
    '',
    ...list(
      'Failed:',
      steps.flatMap((step) => step.failed ?? []),
    ),
    ...list(
      'Needed a second try. The pull request waits until the cause is known:',
      steps.flatMap((step) => step.shaky ?? []),
    ),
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

function fetched(ref) {
  git('fetch', '-q', 'origin', ref);
  return git('rev-parse', 'FETCH_HEAD');
}

async function main() {
  const number = process.argv[2];
  if (number !== undefined && !/^\d+$/.test(number)) {
    throw new Error('Give the number of a pull request, or nothing.');
  }
  const mainSha = fetched('main');
  const head = number ? fetched(`refs/pull/${number}/head`) : git('rev-parse', 'HEAD');

  const work = mkdtempSync(join(tmpdir(), 'validate-'));
  const folder = join(work, 'app');
  let child;
  /** Whether there is something in the logs to look into. */
  let isKept = false;
  const cleanUp = () => {
    try {
      if (child?.exitCode === null) process.kill(-child.pid);
    } catch {
      // It has just ended by itself.
    }
    rmSync(isKept ? folder : work, { recursive: true, force: true });
    git('worktree', 'prune');
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      cleanUp();
      process.exit(1);
    });
  }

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
        env: { ...process.env, NO_COLOR: '1', ...env },
        stdio: ['ignore', out, out],
      });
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

    const plan = stepsFor({
      port: await freePort(),
      unitReport: join(work, 'unit.json'),
      browserReport: join(work, 'browser.json'),
    });
    const steps = [];
    for (const [i, step] of plan.entries()) {
      const log = join(work, `${i + 1}.log`);
      const start = Date.now();
      const isPassed = await perform(step, log);
      const seconds = Math.round((Date.now() - start) / 1000);
      const { name, report } = step;
      const tests = report?.();
      steps.push({ name, isPassed, seconds, ...tests });
      console.log(`${isPassed ? '✓' : '✗'} ${name}, ${inWords(seconds)}`);
      if (!isPassed || tests?.shaky.length) {
        isKept = true;
        console.log(`What it printed is in ${log}`);
      }
      if (isPassed) continue;
      const printed = stripVTControlCharacters(readFileSync(log, 'utf8')).trimEnd();
      console.log(printed.split('\n').slice(-60).join('\n'));
      break;
    }

    keep('screenshots', '.');
    if (isKept) keep('test-results', work); // what was on the page when a browser test failed
    const body = comment({ head, main: mainSha, steps });
    console.log(number ? `Posted: ${post(number, body)}` : 'Not posted, without a pull request.');
    const problems = [
      ...(steps.every((s) => s.isPassed) ? [] : ['It failed.']),
      ...steps.flatMap(({ shaky = [] }) => shaky.map((name) => `Needed a second try: ${name}`)),
      ...(git('ls-remote', 'origin', 'refs/heads/main').startsWith(mainSha)
        ? []
        : ['Main has moved on meanwhile. Run this again before merging.']),
    ];
    for (const problem of problems) console.log(problem);
    return problems.length === 0;
  } finally {
    cleanUp();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then(
    (isGood) => process.exit(isGood ? 0 : 1),
    (error) => {
      console.error(error.message);
      process.exit(1);
    },
  );
}
