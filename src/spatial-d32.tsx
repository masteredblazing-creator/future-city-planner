import { createRoot } from 'react-dom/client';
import { createSession } from './application/session.ts';
import architecture from './visual-d2/architecture-d2.webp?inline';
import spatialArchitecture from './visual-d32/sites.webp?inline';
import { Workbench } from './ui/Workbench.tsx';
import './styles.css';

function browserStorage() {
  try { return window.localStorage; } catch { return undefined; }
}
const session = createSession(browserStorage(), 'free', true);
createRoot(document.getElementById('root')!).render(<Workbench session={session} artTrial={{architecture,spatialArchitecture}} />);
