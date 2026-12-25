/** How the app gets onto a home screen from here. Every system has a way of its own. */

export type Way =
  /** The browser has offered to do it. */
  | 'prompt'
  /** By hand, from the menu of Safari on an iPhone or iPad. */
  | 'safari'
  /** Another browser there, or an app that shows pages. Most have the same menu somewhere else. */
  | 'ios'
  /** By hand, from the menu of Safari on a Mac. */
  | 'dock'
  /** By hand, from the menu of any other browser. */
  | 'menu';

export interface Browser {
  userAgent: string;
  maxTouchPoints: number;
  hasPrompt: boolean;
}

/** An iPad says that it is a Mac, but no Mac has a touch screen. */
export const isApplePhone = ({ userAgent, maxTouchPoints }: Omit<Browser, 'hasPrompt'>): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

/** What Safari calls itself. All the others there put a name in between, or leave something out. */
const SAFARI = /\(KHTML, like Gecko\) Version\/[\d.]+ (Mobile\/\w+ )?Safari\/[\d.]+$/;

export function wayFor(browser: Browser): Way {
  if (browser.hasPrompt) return 'prompt';
  const isSafari = SAFARI.test(browser.userAgent);
  if (isApplePhone(browser)) return isSafari ? 'safari' : 'ios';
  return isSafari && /Macintosh/.test(browser.userAgent) ? 'dock' : 'menu';
}

/**
 * Whether the app, once it is on the home screen or in the Dock, starts with nothing: Apple gives it
 * records of its own, apart from those in the browser. Then it matters which of them comes first.
 */
export const keepsOwnRecords = (way: Way): boolean => way !== 'prompt' && way !== 'menu';
