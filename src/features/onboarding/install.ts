/** Whether the app is on the home screen of this device, and what this browser offers for that. */
import { useSyncExternalStore } from 'react';
import { type Way, wayFor } from './model/platform';
import { check } from './writes';

/** Chrome and its relatives send this once they are willing to install the app. */
interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let offer: InstallPrompt | null = null;
let wasInstalled = false;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

// Sent once, soon after the page has opened, so this listens from the start.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // the browser would show a banner of its own over the tabs
  offer = event as InstallPrompt;
  tell();
});
window.addEventListener('appinstalled', () => {
  offer = null;
  wasInstalled = true;
  tell();
  void check({ install: true });
});

/** Opened from the home screen, or put there a moment ago. */
export const isInstalled = (): boolean =>
  wasInstalled ||
  window.matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true);

const way = (): Way =>
  wayFor({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    hasPrompt: offer !== null,
  });

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useIsInstalled = (): boolean => useSyncExternalStore(subscribe, isInstalled);
export const useWay = (): Way => useSyncExternalStore(subscribe, way);

/** Asks the browser to do it. The browser asks once more itself. */
export async function install(): Promise<void> {
  const asked = offer;
  offer = null; // it can be used only once
  tell();
  await asked?.prompt();
}
