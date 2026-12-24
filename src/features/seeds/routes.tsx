import { Navigate, useLocation } from 'react-router';
import type { AppRoute } from '@/app/extensions';
import { EditPacketPage, NewPacketPage } from './components/PacketPage';
import { SEEDS } from './paths';

/** The seed box is a view of Plan. Its short address is for links from elsewhere. */
function ToSeeds() {
  return <Navigate to={{ pathname: SEEDS, search: useLocation().search }} replace />;
}

export const routes: AppRoute[] = [
  { path: '/seeds', Component: ToSeeds },
  { path: '/seeds/new', Component: NewPacketPage },
  { path: '/seeds/:id/edit', Component: EditPacketPage },
];
