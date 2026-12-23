/** Facts about this build and where it is being served from. */

export const isPreviewBuild = import.meta.env.VITE_PREVIEW === '1';

/** Keeps preview databases apart from real data on the same origin. */
export const dbNamespace: string = import.meta.env.VITE_DB_NAMESPACE ?? '';

/**
 * raw.githack.com is one origin shared with other people's pages, so the app runs there in demo
 * mode: no service worker, location in memory only, and a banner saying data is temporary.
 */
export function isDemoHost(hostname: string): boolean {
  return hostname === 'githack.com' || hostname.endsWith('.githack.com');
}

export function shouldRegisterServiceWorker(hostname: string, preview = isPreviewBuild): boolean {
  return !preview && !isDemoHost(hostname);
}
