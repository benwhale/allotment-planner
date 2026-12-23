import { registerSW } from 'virtual:pwa-register';
import { useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router';
import { shouldRegisterServiceWorker } from '../env';
import { Welcome } from './Welcome';

export function App() {
  useEffect(() => {
    if (shouldRegisterServiceWorker(window.location.hostname)) registerSW();
  }, []);

  return (
    <HashRouter>
      <Routes>
        <Route path="*" element={<Welcome />} />
      </Routes>
    </HashRouter>
  );
}
