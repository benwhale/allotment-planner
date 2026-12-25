import { registerSW } from 'virtual:pwa-register';
import { useEffect } from 'react';
import { shouldRegisterServiceWorker } from '../env';
import { showToast } from '../ui/Toast';

/** Coming back sooner than this is still the same look at the app. */
const BETWEEN_LOOKS_MS = 60_000;

/** Registers the offline worker and offers a new version when one has been downloaded. */
export function useAppUpdates(): void {
  useEffect(() => {
    if (!shouldRegisterServiceWorker(window.location.hostname)) return;
    let checkedAt = Date.now();
    let registration: ServiceWorkerRegistration | undefined;
    const update = registerSW({
      onNeedRefresh: () => {
        showToast({
          id: 'update',
          title: 'Update available',
          action: { label: 'Update', run: () => void update(true) },
          timeout: 0,
        });
      },
      onRegisteredSW: (_url, found) => {
        registration = found;
      },
    });
    // An installed app is seldom started anew, so look again when it comes back into view.
    const look = () => {
      if (document.visibilityState !== 'visible' || Date.now() - checkedAt < BETWEEN_LOOKS_MS)
        return;
      checkedAt = Date.now();
      registration?.update().catch(() => undefined); // offline
    };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
}
