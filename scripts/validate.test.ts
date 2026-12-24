import { describe, expect, it } from 'vitest';
import { browserTests, comment, unitTests } from './validate.mjs';

const [head, main] = ['a'.repeat(40), 'b'.repeat(40)];
const step = (name: string, more = {}) => ({ name, isPassed: true, seconds: 5, ...more });

describe('what is posted on the pull request', () => {
  it('begins with a line that a merge can go by', () => {
    const body = comment({
      head,
      main,
      steps: [
        step('Privacy scan'),
        step('Browser tests', { seconds: 200, passed: 212, failed: [], shaky: [] }),
      ],
    });
    expect(body.split('\n')[0]).toBe(`Validate: PASSED at ${head} with main ${main}`);
    expect(body).toContain('| Privacy scan | Passed | 5 s |');
    expect(body).toContain('| Browser tests | Passed, 212 tests | 3 min 20 s |');
    expect(body).not.toMatch(/Failed|second try/);
  });

  it('says what failed', () => {
    const failed = ['Pixel: plot.spec.ts:4 a bed is moved'];
    const body = comment({
      head,
      main,
      steps: [
        step('Privacy scan'),
        step('Browser tests', { isPassed: false, passed: 9, failed, shaky: [] }),
      ],
    });
    expect(body.split('\n')[0]).toBe(`Validate: FAILED at ${head} with main ${main}`);
    expect(body).toContain('Failed:\n- `Pixel: plot.spec.ts:4 a bed is moved`');
  });

  it('says what needed a second try', () => {
    const shaky = ['iPhone: sheet.spec.ts:80 a drag'];
    const body = comment({ head, main, steps: [step('Browser tests', { passed: 9, shaky })] });
    expect(body).toMatch(/^Validate: PASSED/);
    expect(body).toMatch(/second try.*\n- `iPhone: sheet.spec.ts:80 a drag`/);
  });
});

describe('reading the reports', () => {
  it('names the unit tests that failed', () => {
    const report = {
      numPassedTests: 7,
      testResults: [
        {
          name: '/tmp/validate-x/app/src/ui/kit.test.tsx',
          assertionResults: [
            { status: 'passed', fullName: 'a button is pressed' },
            { status: 'failed', fullName: 'a stamp is read' },
          ],
        },
      ],
    };
    expect(unitTests(report)).toEqual({
      passed: 7,
      failed: ['src/ui/kit.test.tsx a stamp is read'],
      shaky: [],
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
    });
  });

  it('has nothing to say of a report that was never written', () => {
    expect(unitTests(undefined)).toEqual({ passed: 0, failed: [], shaky: [] });
    expect(browserTests(undefined)).toEqual({ passed: 0, failed: [], shaky: [] });
  });
});
