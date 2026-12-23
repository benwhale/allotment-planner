import type { AppRoute } from '../extensions';
import { GalleryScreen } from './GalleryScreen';

/** Not linked from the app. Any folder can add pages like this one with its own dev-routes.tsx. */
export const routes: AppRoute[] = [{ path: '/dev/gallery', Component: GalleryScreen }];
