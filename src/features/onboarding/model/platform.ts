/** How the app gets onto a home screen from here. Every system has a way of its own. */

export type Way =
  /** The browser has offered to do it. */
  | 'prompt'
  /** By hand, from the menu of Safari on an iPhone or iPad. */
  | 'safari'
  /** Another browser on an iPhone or iPad, which has the same menu in another place. */
  | 'ios'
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

export function wayFor(browser: Browser): Way {
  if (browser.hasPrompt) return 'prompt';
  if (!isApplePhone(browser)) return 'menu';
  return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo/.test(browser.userAgent) ? 'ios' : 'safari';
}
