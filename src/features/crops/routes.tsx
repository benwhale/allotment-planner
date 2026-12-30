import { Navigate, useLocation } from 'react-router';
import type { AppRoute } from '@/app/extensions';
import { CropPage } from './components/CropPage';
import { EditCropPage, NewCropPage } from './components/OwnCropPage';
import { ProblemPage } from './components/ProblemPage';
import { CROPS } from './paths';

/** The library is a view of Plan. Its short address is for links from elsewhere. */
function ToCrops() {
  return <Navigate to={{ pathname: CROPS, search: useLocation().search }} replace />;
}

export const routes: AppRoute[] = [
  { path: '/crops', Component: ToCrops },
  { path: '/crops/new', Component: NewCropPage },
  { path: '/crops/:id', Component: CropPage },
  { path: '/crops/:id/edit', Component: EditCropPage },
  { path: '/problems/:id', Component: ProblemPage, besidePlot: 'from-there' },
];
