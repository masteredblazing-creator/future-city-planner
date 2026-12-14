import { createRoot } from 'react-dom/client';
import { createSession } from './application/session.ts';
import architecture from './visual-d2/architecture-d2.webp?inline';
import spatialArchitecture from './visual-d32/sites.webp?inline';
import { Workbench } from './ui/Workbench.tsx';
import './styles.css';
import './glass.css';

import { browserStorage } from './persistence/browser.ts';
import { startExpedition } from './content/worlds.ts';
import { levels } from './content/expedition.ts';
const requested = new URLSearchParams(location.search).get('campaign');
const field = levels.find(level=>level.id===requested);
if (field) startExpedition(field);
const session = createSession(browserStorage(), 'free', true);
createRoot(document.getElementById('root')!).render(<Workbench session={session} artTrial={{architecture,spatialArchitecture}} />);
