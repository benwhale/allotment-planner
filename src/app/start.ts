import {
  correctGuesses,
  db,
  readAhead,
  readLayout,
  refileVarieties,
  repo,
  seedIfEmpty,
} from '../db';
import { keepInStep } from '../services/sync';
import { weatherService } from '../services/weather';

/** After this the first screen opens with what there is, and the rest follows. */
const LONGEST_WAIT_MS = 2000;

/**
 * Opens the database: the starter plot on first run, then anything that fell due since last time.
 * Then everything that the screens are made of is fetched into memory, so that each of them is
 * complete in its first picture and nothing on it moves or comes late.
 */
export async function start(): Promise<void> {
  const letters = loadLetters();
  await seedIfEmpty(db, repo);
  await correctGuesses(db, repo);
  await refileVarieties(db, repo);
  await repo.settleLedger();
  // What cannot be read is for the screens to say.
  const everything = Promise.allSettled([readAhead(), readWeather(), letters]);
  await Promise.race([everything, new Promise((done) => setTimeout(done, LONGEST_WAIT_MS))]);
  // What other devices changed comes in while the first screen is there already.
  keepInStep();
  // Asks the browser not to clear our data. Settings shows the answer. Not awaited: some browsers
  // put the question to the user, and the app must open meanwhile.
  void navigator.storage?.persist?.().catch(() => false);
}

/** The weather kept from last time. Asking for new weather waits for a screen that shows it. */
async function readWeather(): Promise<void> {
  const layout = await readLayout();
  await weatherService.setLocation(layout?.plot.location ?? null);
}

/** The typefaces, for the letters that English needs. The browser fetches the others on demand. */
async function loadLetters(): Promise<void> {
  const faces = [...(document.fonts ?? [])].filter((face) => /^U\+0+-/i.test(face.unicodeRange));
  await Promise.allSettled(faces.map((face) => face.load()));
}
