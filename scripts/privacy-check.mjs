// Fails when personal terms, UK postcodes or coordinate-like numbers appear in tracked files.
// The repository and its CI logs are public, so findings name the file and line, never the text.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const binary = /\.(png|jpe?g|webp|gif|ico|woff2?|zip|pdf)$/i;
// Made-up or public example places are allowed in tests, fixtures and the research notes.
const allowsPlaces = [/\.test\.tsx?$/, /(^|\/)fixtures\//, /^e2e\//, /^docs\/research\//];
const skip = [/^package-lock\.json$/];

const number = String.raw`-?\d{1,3}\.\d{3,}`;
const coordinateRules = [
  // a latitude in the British Isles, then a longitude
  /(?<![\d.])(?:4[9]|5\d|6[01])\.\d{3,}\s*,\s*-?\d{1,2}\.\d{3,}/,
  // a named latitude or longitude
  new RegExp(String.raw`\b(?:lat|latitude|lon|lng|longitude)\b["']?\s*[:=]\s*["']?${number}`, 'i'),
];
const postcode = /\b[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}\b/;

/** @returns {{ line: number, rule: string }[]} */
export function scanText(file, text, denylist = []) {
  const findings = [];
  const placesAllowed = allowsPlaces.some((r) => r.test(file));
  for (const [i, line] of text.split('\n').entries()) {
    const lower = line.toLowerCase();
    denylist.forEach((term, n) => {
      if (lower.includes(term)) findings.push({ line: i + 1, rule: `denylisted term ${n + 1}` });
    });
    if (placesAllowed) continue;
    if (coordinateRules.some((r) => r.test(line))) {
      findings.push({ line: i + 1, rule: 'looks like coordinates' });
    }
    if (postcode.test(line)) findings.push({ line: i + 1, rule: 'looks like a postcode' });
  }
  return findings;
}

/** Terms are separated by commas or new lines. Very short ones would match everywhere. */
export function parseDenylist(raw = '') {
  return raw
    .split(/[\n,]/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 3);
}

function main() {
  const denylist = parseDenylist(process.env.PRIVACY_DENYLIST);
  if (denylist.length === 0) console.log('PRIVACY_DENYLIST is not set: checking patterns only.');
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    encoding: 'utf8',
  })
    .split('\0')
    .filter((f) => f && !skip.some((r) => r.test(f)));

  let failures = 0;
  for (const file of files) {
    for (const [n, term] of denylist.entries()) {
      if (file.toLowerCase().includes(term)) {
        failures++;
        console.error(`A file name contains denylisted term ${n + 1}`);
      }
    }
    if (binary.test(file)) continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue; // deleted in the working tree but still tracked
    }
    for (const { line, rule } of scanText(file, text, denylist)) {
      failures++;
      console.error(`${file}:${line}: ${rule}`);
    }
  }
  if (failures > 0) {
    console.error(`${failures} possible privacy problem(s). This repository is public.`);
    process.exit(1);
  }
  console.log(`Privacy check passed for ${files.length} files.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
