/**
 * The pairing code: 120 random bits and a check, in letters that are hard to mix up. It is all that
 * a device needs to read the records, so it is never sent anywhere.
 */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 24;

/**
 * Catches any one wrong letter, and any two that changed places. Each step doubles in the field of
 * 32 elements (x⁵ + x² + 1), in which 31 doublings all differ, so every place counts differently.
 */
function checkOf(letters: string): string {
  const sum = [...letters].reduce((so, letter) => {
    const doubled = (so ^ LETTERS.indexOf(letter)) << 1;
    return doubled > 31 ? doubled ^ 0b100101 : doubled;
  }, 0);
  return LETTERS.charAt(sum);
}

const inGroups = (letters: string) => letters.match(/.{5}/g)?.join('-') ?? letters;

export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(LENGTH));
  const letters = [...bytes].map((b) => LETTERS.charAt(b % 32)).join('');
  return inGroups(letters + checkOf(letters));
}

/** The code as it was made, from what somebody typed. Null when it cannot be right. */
export function readCode(typed: string): string | null {
  const letters = typed
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (letters.length !== LENGTH + 1 || [...letters].some((c) => !LETTERS.includes(c))) return null;
  const body = letters.slice(0, LENGTH);
  return checkOf(body) === letters.at(-1) ? inGroups(letters) : null;
}
