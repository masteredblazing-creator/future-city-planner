import { createRoot } from 'react-dom/client';
import { createSession } from './application/session.ts';
import { D3_SAVE_KEY } from './rendering/isometric/assets.ts';
import architecture from './visual-d2/architecture-d2.webp?inline';
import { Workbench } from './ui/Workbench.tsx';
import './styles.css';
import './glass.css';

function browserStorage() {
  try { return window.localStorage; } catch { return undefined; }
}

const browser = browserStorage();
const storage = browser && {
  getItem: () => browser.getItem(D3_SAVE_KEY),
  setItem: (_key: string, value: string) => browser.setItem(D3_SAVE_KEY, value),
};
const session = createSession(storage, 'free');
const artTrial = { architecture };
createRoot(document.getElementById('root')!).render(<Workbench session={session} artTrial={artTrial} />);
