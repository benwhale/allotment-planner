// One of the parts that `npm run validate -- <number>` splits its work into. GitHub runs them all at
// once, each on a machine of its own: .github/workflows/validate.yml. It prints what came of it on
// one line, which validate.mjs looks for in the log, and never ends with an error: GitHub would
// email that to the owner, and whoever validates hears of it anyway.
//
//   node scripts/validate-part.mjs 'iPhone 3/10'
//
// A part is one of these or several, with a comma between: `checks`, `speed`, and a share of `unit`,
// `iPhone` or `Pixel`.
import { spawn } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  allTests,
  browserTests,
  MARK,
  readJson,
  speedTest,
  timesFile,
  unitTests,
} from './validate.mjs';

/** Tests in Playwright's list, such as `[Pixel] › bed.spec.ts:12:3 › a bed is watered`. */
export const testsIn = (list) =>
  list
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^\[[^\]]+\] › /.test(line));

/** Its phone, file and title, without the line number, which changes all the time. */
export function nameOf(test) {
  const [phone, place, ...titles] = test.split(' › ');
  return [phone, place.split(':')[0], titles.at(-1)].join(' › ');
}

/**
 * Splits tests so that every machine is busy for about as long: the longest first, each to whoever
 * has the least to do. All machines work this out for themselves, and come to the same.
 *
 * @param {string[]} tests
 * @param {Record<string, number>} times in seconds. A test that is not in there counts as a usual one.
 * @param {number} machines
 * @returns {string[][]}
 */
export function split(tests, times, machines) {
  const known = tests.map((t) => times[nameOf(t)]).filter((s) => s !== undefined);
  const usual = known.toSorted((a, b) => a - b)[Math.floor(known.length / 2)] ?? 1;
  const parts = Array.from({ length: machines }, () => ({ seconds: 0, tests: [] }));
  const sorted = tests
    .map((test) => ({ test, seconds: times[nameOf(test)] ?? usual }))
    .toSorted((a, b) => b.seconds - a.seconds || (a.test < b.test ? -1 : 1));
  for (const { test, seconds } of sorted) {
    const least = parts.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    least.tests.push(test);
    least.seconds += seconds;
  }
  return parts.map(({ tests }) => tests);
}

/** Runs a command, shows what it prints, and gives that back as well. */
const perform = (command, env = {}) =>
  new Promise((resolve) => {
    const child = spawn(command, {
      shell: true,
      env: { ...process.env, CI: 'true', NO_COLOR: '1', ...env },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let printed = '';
    child.stdout.on('data', (data) => {
      printed += data;
      process.stdout.write(data);
    });
    child.on('close', (code) => resolve({ isPassed: code === 0, printed }));
  });

/** How long each test took, by the same name as in the file above. */
export const timesOf = (report) =>
  Object.fromEntries(
    allTests(report).map((t) => [`[${t.phone}] › ${t.file} › ${t.title}`, t.seconds]),
  );

async function browser(project, part, of) {
  const work = mkdtempSync(join(tmpdir(), 'part-'));
  const [list, builds] = await Promise.all([
    perform(`npx playwright test --list --project=${project} --grep-invert ${speedTest}`),
    // Vite refuses to make both at the same time.
    perform('npm run build && npm run build:preview'),
  ]);
  if (!list.isPassed || !builds.isPassed) return { isPassed: false };
  const all = testsIn(list.printed);
  const mine = split(all, readJson(timesFile) ?? {}, of)[part - 1];
  writeFileSync(join(work, 'list.txt'), mine.join('\n'));
  const report = join(work, 'report.json');
  const { isPassed } = await perform(
    `npx playwright test --test-list ${join(work, 'list.txt')} --trace off --forbid-only --retries 1 --max-failures 10 --workers ${availableParallelism()} --reporter line,json`,
    {
      E2E_IS_BUILT: '1',
      NO_PICTURES: '1', // nobody gets them from here (e2e/pictures.ts)
      IPHONE_WORKERS: String(availableParallelism()),
      PLAYWRIGHT_JSON_OUTPUT_FILE: report,
    },
  );
  // What was on the page when a test failed.
  for (const file of globSync('test-results/**/*.md')) {
    console.log(`── ${file}\n${readFileSync(file, 'utf8')}`);
  }
  const found = readJson(report);
  return {
    isPassed,
    ...browserTests(found),
    total: all.length,
    times: timesOf(found),
  };
}

async function checks() {
  const all = await Promise.all([
    perform('npm run privacy'),
    perform('npm run lint'),
    perform('npm run typecheck'),
  ]);
  return { isPassed: all.every((c) => c.isPassed) };
}

async function speed() {
  const report = join(mkdtempSync(join(tmpdir(), 'part-')), 'report.json');
  const { isPassed } = await perform(
    `npx playwright test ${speedTest} --trace off --forbid-only --retries 1 --workers 1 --reporter line,json`,
    { PLAYWRIGHT_JSON_OUTPUT_FILE: report },
  );
  return { isPassed, ...browserTests(readJson(report)) };
}

async function unit(part, of) {
  const report = join(mkdtempSync(join(tmpdir(), 'part-')), 'report.json');
  const { isPassed } = await perform(
    `npx vitest run --shard ${part}/${of} --reporter=default --reporter=json --outputFile.json=${report}`,
  );
  return { isPassed, ...unitTests(readJson(report)) };
}

function carryOut(task) {
  const [kind, share = '1/1'] = task.split(' ');
  const [part, of] = share.split('/').map(Number);
  if (kind === 'checks') return checks();
  if (kind === 'speed') return speed();
  if (kind === 'unit') return unit(part, of);
  return browser(kind, part, of);
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const results = {};
  for (const task of process.argv[2].split(', ')) {
    const start = Date.now();
    const result = await carryOut(task);
    results[task] = { ...result, seconds: Math.round((Date.now() - start) / 1000) };
  }
  console.log(`\n${MARK}${JSON.stringify(results)}`);
}
