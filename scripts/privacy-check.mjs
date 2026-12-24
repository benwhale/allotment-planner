// Fails when personal terms, UK postcodes or coordinate-like numbers appear in tracked files.
// The repository and the logs of its workflows are public, so findings name the file and line, never the text.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const binary = /\.(png|jpe?g|webp|gif|ico|woff2?|zip|pdf)$/i;
// Made-up or public example places are allowed in tests, fixtures and the research notes.
const allowsPlaces = [/\.test\.tsx?$/, /(^|\/)fixtures\//, /^e2e\//, /^docs\/research\//];
const skip = [/^package-lock\.json$/];

const lat = String.raw`(?:4[9]|5\d|6[01])\.\d{3,}`; // latitudes of the British Isles
const lon = String.raw`-?\d{1,2}\.\d{3,}`;
const gap = String.raw`["']?\s*,\s*["']?`;
const coordinateRules = [
  // A pair in either order. \s spans line breaks, so a pair split over two lines is caught too.
  new RegExp(String.raw`(?<![\d.])${lat}${gap}${lon}`, 'g'),
  new RegExp(String.raw`(?<![\d.])${lon}${gap}${lat}(?!\d)`, 'g'),
  // A named value with two or more decimals: latitude=, "lon":, plotLat =, home_lng:
  /(?:\b|_)(?:lat|latitude|lon|lng|longitude)["']?\s*[:=]\s*["']?-?\d{1,3}\.\d{2,}/gi,
  /[a-z](?:Lat|Latitude|Lon|Lng|Longitude)["']?\s*[:=]\s*["']?-?\d{1,3}\.\d{2,}/g,
];
const postcodeRules = [
  /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/g,
  /\b[a-z]{1,2}\d[a-z\d]? \d[a-z]{2}\b/g, // lower case needs the space, or hashes would match
];

/** @returns {{ line: number, rule: string }[]} */
export function scanText(file, text, denylist = []) {
  const findings = [];
  const lineAt = (index) => text.slice(0, index).split('\n').length;
  const add = (index, rule) => {
    const line = lineAt(index);
    if (!findings.some((f) => f.line === line && f.rule === rule)) findings.push({ line, rule });
  };

  const lower = text.toLowerCase();
  denylist.forEach((term, n) => {
    for (let i = lower.indexOf(term); i !== -1; i = lower.indexOf(term, i + term.length)) {
      add(i, `denylisted term ${n + 1}`);
    }
  });
  if (allowsPlaces.some((r) => r.test(file))) return findings;
  for (const rule of coordinateRules) {
    for (const match of text.matchAll(rule)) add(match.index, 'looks like coordinates');
  }
  for (const rule of postcodeRules) {
    for (const match of text.matchAll(rule)) add(match.index, 'looks like a postcode');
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
