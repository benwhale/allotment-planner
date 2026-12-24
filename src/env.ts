/** Facts about this build and where it is being served from. */

export const isPreviewBuild = import.meta.env.VITE_PREVIEW === '1';

/**
 * raw.githack.com is one origin shared with other people's pages, so the app runs there in demo
 * mode: no service worker, location in memory only, and a banner saying data is temporary.
 */
export function isDemoHost(hostname: string): boolean {
  return hostname === 'githack.com' || hostname.endsWith('.githack.com');
}

/**
 * A localStorage key for this deployment only. The app and its previews share one origin, so a bare
 * name would let a preview change the real app. index.html builds the theme's key the same way.
 */
export const localKey = (name: string, path = globalThis.location?.pathname ?? '/'): string =>
  `allotment-${name}:${path.replace(/[^/]*$/, '')}`;

export function shouldRegisterServiceWorker(hostname: string, preview = isPreviewBuild): boolean {
  return !preview && !isDemoHost(hostname);
}
