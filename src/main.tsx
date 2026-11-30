import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { createSession } from './application/session.ts';
import { Workbench } from './ui/Workbench.tsx';
import './styles.css';
import type { Mode } from './content/worlds.ts';

function browserStorage() {
  try { return window.localStorage; } catch { return undefined; }
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing React root');
const storage = browserStorage();
const sessions = { challenge: createSession(storage), free: createSession(storage, 'free') };
function App() {
  // Keep the last viewport mode separate from both city snapshots.
  const [mode, setMode] = useState<Mode>(() => {
    try { return storage?.getItem('future-city:mode') === 'free' ? 'free' : 'challenge'; } catch { return 'challenge'; }
  });
  return <Workbench key={mode} session={sessions[mode]} switchMode={(next) => {
    try { storage?.setItem('future-city:mode', next); } catch { /* the switch still works without storage */ }
    setMode(next);
  }} />;
}
createRoot(container).render(<App />);
