// Runs everything that a merge must not break, on what main will be after it: a pull request as it
// is on GitHub, merged with the latest main.
//
//   npm run validate -- 52          tests pull request 52 on GitHub's machines, all parts at once, and
//                                   posts the result on it. Takes about two minutes.
//   npm run validate -- 52 --here   the same on this machine, in a clean folder, one step after the
//                                   other. For when GitHub's machines are out of order, and for the
//                                   pictures of the key screens: it leaves them all in screenshots/.
//                                   Takes about twenty minutes.
//   npm run validate                tests what is committed here, on this machine, and posts nothing
//
// It ends with an error unless every test ran and passed at the first try and main is still what it
// was, so that a merge can follow it with `&&`: docs/04-build-plan.md section 2.2.
//
// What each of GitHub's machines does is in validate-part.mjs and .github/workflows/validate.yml.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  closeSync,
  cpSync,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify, stripVTControlCharacters } from 'node:util';

const execLater = promisify(execFile);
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

/**
 * The comment on the pull request. Its first line is what a merge looks for.
 *
 * @param {{ head: string, main: string, steps: any[], seconds?: number, replaced?: string[] }} run
 */
export function comment({ head, main, steps, seconds, replaced = [] }) {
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
    `Tested as main will be after the merge${seconds ? `, in ${inWords(seconds)}` : ', in a clean folder'}.`,
    '',
    ...(replaced.length > 0
      ? [
          `Done by a second machine, after the first gave up before any test: ${replaced.join('; ')}.`,
          '',
        ]
      : []),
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

/** One step after the other on this machine, in a clean folder. */
async function runHere({ head, main: mainSha, title }) {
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
    console.log(title);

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
    return { steps };
  } finally {
    cleanUp();
  }
}

// ── On GitHub's machines ─────────────────────────────────────────────────────

/**
 * GitHub runs 20 at once for an account like this one, and the preview of a pull request needs one.
 * What stands in one name is done by one machine, one after the other. The speed of the map comes
 * right after the checks, while the machine has nothing else to do.
 */
const shares = (kind, of) => Array.from({ length: of }, (_, i) => `${kind} ${i + 1}/${of}`);
export const PARTS = [
  'checks, speed, unit 1/5',
  'unit 2/5, unit 3/5',
  'unit 4/5, unit 5/5',
  ...shares('iPhone', 10),
  ...shares('Pixel', 6),
];

/** What the line with the result of a part begins with, in its log. */
export const MARK = 'RESULT OF THIS PART: ';

/** How long each browser test took in some run. validate-part.mjs shares them out by that. */
export const timesFile = join(import.meta.dirname, 'test-times.json');

const workflow = '.github/workflows/validate.yml';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What a part printed, once it is there: the log can come a moment after the end. */
async function logOf(job) {
  for (let i = 0; i < 5; i++) {
    try {
      const path = `repos/{owner}/{repo}/actions/jobs/${job.id}/logs`;
      const { stdout } = await execLater('gh', ['api', path], { maxBuffer: 64 * 1024 * 1024 });
      return stdout;
    } catch {
      await wait(1000);
    }
  }
  return '';
}

/** Whether a machine gave up before any test, for example because a download got stuck. */
const gaveUp = ({ steps = [] }) => {
  const test = steps.find((step) => step.name === 'Test');
  return !test || test.conclusion === 'skipped' || test.status === 'queued';
};

/**
 * Has GitHub run some parts, and gives back the log of each that has ended, and whether its machine
 * gave up. Waiting for a free machine can take longer than the tests.
 *
 * @returns {Promise<Map<string, { log: string, isLost: boolean }>>}
 */
async function runParts(parts, { head, main, ref }) {
  const id = randomUUID().slice(0, 8);
  const inputs = Object.entries({ id, head, main, parts: JSON.stringify(parts) });
  run(
    'gh',
    'api',
    `repos/{owner}/{repo}/actions/workflows/validate.yml/dispatches`,
    ...['-f', `ref=${ref}`],
    ...inputs.flatMap(([name, value]) => ['-f', `inputs[${name}]=${value}`]),
  );
  const ends = new Map();
  const latest = Date.now() + 30 * 60_000;
  let found;
  while (ends.size < parts.length && Date.now() < latest) {
    await wait(Number(process.env.VALIDATE_POLL_MS ?? 2500));
    try {
      found ??= github(
        'actions/workflows/validate.yml/runs?event=workflow_dispatch&per_page=20',
      ).workflow_runs.find((r) => r.display_title.endsWith(id));
      if (!found) continue;
      const { jobs } = github(`actions/runs/${found.id}/jobs?per_page=100`);
      const ended = jobs.filter((job) => job.status === 'completed' && !ends.has(job.name));
      await Promise.all(
        ended.map(async (job) => {
          ends.set(job.name, { log: await logOf(job), isLost: gaveUp(job) });
        }),
      );
    } catch (error) {
      console.log(`GitHub did not answer, and is asked again: ${error.message.split('\n')[0]}`);
    }
  }
  return ends;
}

/** @returns {Record<string, any> | undefined} what came of each thing that a part did */
export function resultIn(log = '') {
  const line = log.split('\n').findLast((l) => l.includes(MARK));
  return line && JSON.parse(line.slice(line.indexOf(MARK) + MARK.length));
}

/**
 * The parts as a few steps. One counts as passed only if it did in all parts that have some of it, and
 * if each test of a phone was run by one of them.
 *
 * @param {string[]} names of all parts
 * @param {Map<string, any>} results of those that have one: by what the part did, such as `unit 1/5`
 */
export function stepsFrom(names, results) {
  const titles = {
    checks: 'Privacy, format and types',
    unit: 'Unit tests',
    iPhone: 'Browser tests on the iPhone',
    Pixel: 'Browser tests on the Pixel',
    speed: 'Speed of the map, on its own',
  };
  const tasks = names.flatMap((part) =>
    part.split(', ').map((task) => ({ task, result: results.get(part)?.[task] })),
  );
  return Object.entries(titles).map(([kind, name]) => {
    const mine = tasks.filter(({ task }) => task.split(' ')[0] === kind);
    const all = mine.map(({ task, result }) => {
      if (!result) return { isPassed: false, failed: [`${task} did not end`] };
      const isExplained = result.isPassed || result.failed?.length > 0;
      return isExplained ? result : { ...result, failed: [`${task}: see its log`] };
    });
    const list = (of) => all.flatMap((r) => r[of] ?? []);
    const [failed, shaky, skipped] = [list('failed'), list('shaky'), list('skipped')];
    const passed = all.reduce((sum, r) => sum + (r.passed ?? 0), 0);
    let isPassed = all.every((r) => r.isPassed && r.passed !== 0);
    const ran = passed + failed.length + skipped.length;
    const total = all.find((r) => r.total !== undefined)?.total;
    if (isPassed && total !== undefined && total !== ran) {
      isPassed = false;
      failed.push(`Only ${ran} of ${total} tests ran`);
    }
    const seconds = Math.max(0, ...all.map((r) => r.seconds ?? 0));
    return { name, isPassed, seconds, passed, failed, shaky, skipped };
  });
}

/** All parts at once, each on a machine of its own. */
async function runOnGitHub({ head, main, branch, title }, shouldSaveTimes) {
  let tree;
  try {
    tree = git('merge-tree', '--write-tree', '--name-only', '--no-messages', main, head);
  } catch (error) {
    const files = String(error.stdout ?? '').trim();
    throw new Error(
      `This clashes with main in:\n${files.split('\n').slice(1).join('\n') || error.message}\nMerge main in first.`,
    );
  }
  console.log(title);
  // GitHub takes the workflow from a branch: main, unless the pull request changes it.
  const isChanged =
    git('rev-parse', `${tree}:${workflow}`) !== git('rev-parse', `${main}:${workflow}`);
  const where = { head, main, ref: isChanged ? branch : 'main' };

  const ends = await runParts(PARTS, where);
  // Only these get another try. Once the tests of a part have begun, whatever goes wrong may be their
  // fault, and has to be looked into.
  const lost = PARTS.filter((name) => ends.get(name)?.isLost);
  if (lost.length > 0) {
    console.log(`Once more, because the machine gave up: ${lost.join(', ')}`);
    for (const [name, end] of await runParts(lost, where)) ends.set(name, end);
  }

  const results = new Map(
    PARTS.map((name) => [name, resultIn(ends.get(name)?.log)]).filter(([, result]) => result),
  );
  const steps = stepsFrom(PARTS, results);
  for (const step of steps) {
    console.log(`${step.isPassed ? '✓' : '✗'} ${step.name}, ${inWords(step.seconds)}`);
  }
  const unclean = PARTS.filter((name) => !Object.values(results.get(name) ?? [{}]).every(isClean));
  if (unclean.length > 0) {
    const folder = mkdtempSync(join(tmpdir(), 'validate-'));
    for (const name of unclean) {
      const log = join(folder, `${name.replace(/\W+/g, '-')}.log`);
      writeFileSync(log, ends.get(name)?.log ?? '');
      console.log(`What ${name} printed is in ${log}`);
    }
  }
  if (shouldSaveTimes && unclean.length === 0) {
    const times = [...results.values()]
      .flatMap((r) => Object.values(r))
      .flatMap((task) => Object.entries(task.times ?? {}));
    const sorted = Object.fromEntries(times.toSorted(([a], [b]) => (a < b ? -1 : 1)));
    writeFileSync(timesFile, `${JSON.stringify(sorted, null, 2)}\n`);
  }
  return { steps, replaced: lost };
}

// ── The command ──────────────────────────────────────────────────────────────

async function main() {
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
  const [number] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const unknown = flags.find((flag) => !['--here', '--save-times'].includes(flag));
  if (unknown || (number !== undefined && !/^\d+$/.test(number))) {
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
  const start = Date.now();
  const mainSha = fetched('refs/heads/main');
  // Not `refs/pull/<n>/head`, which stays at the commit before for some seconds after a push.
  const head = branch ? fetched(`refs/heads/${branch}`) : git('rev-parse', 'HEAD');
  const title = `${number ? `Pull request ${number}` : 'HEAD'} at ${head}, with main ${mainSha}`;
  const what = { head, main: mainSha, branch, title };

  const isHere = !number || flags.includes('--here');
  const { steps, replaced } = await (isHere
    ? runHere(what)
    : runOnGitHub(what, flags.includes('--save-times')));
  const seconds = isHere ? undefined : Math.round((Date.now() - start) / 1000);
  const body = comment({ head, main: mainSha, steps, seconds, replaced });
  console.log(number ? `Posted: ${post(number, body)}` : 'Not posted, without a pull request.');
  console.log(findings(steps).join('\n'));
  const isLatest = shaOf('refs/heads/main') === mainSha;
  if (!isLatest) console.log('Main has moved on meanwhile. Run this again before merging.');
  return isLatest && steps.every(isClean);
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
