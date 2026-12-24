import '@fontsource-variable/besley/wght.css';
import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/400-italic.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/700.css';
import './ui/index.css';
import { LucideProvider } from 'lucide-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ICON_STROKE } from './ui/icons';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <LucideProvider strokeWidth={ICON_STROKE} nonScalingStroke>
      <App />
    </LucideProvider>
  </StrictMode>,
);
