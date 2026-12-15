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
import { Atlas } from './ui/Atlas.tsx';
const lab=new URLSearchParams(location.search).get('lab') ?? (document.documentElement.hasAttribute('data-atlas')?'atlas':null);
const atlas=lab==='atlas';
const requested = lab ?? new URLSearchParams(location.search).get('campaign');
const field = levels.find(level=>level.id===requested);
if (field) startExpedition(field,!!lab);
const store=browserStorage();
const sandbox=lab==='free'&&store?{
  getItem:(k:string)=>store.getItem('sandbox:'+k),
  setItem:(k:string,v:string)=>store.setItem('sandbox:'+k,v)
}:store;
const session = createSession(atlas?undefined:sandbox, 'free', true);
if(atlas){
  session.commit({type:'bridge',cell:{x:18,y:8}});
  session.commit({type:'bridge',cell:{x:18,y:20}});
  session.commit({type:'build',kind:'shop_local',anchor:{x:14,y:5},facing:3});
  session.commit({type:'build',kind:'home_row',anchor:{x:22,y:7},facing:0});
  for(let day=0;day<4;day++)session.advanceDay();
}
if(lab==='free')document.body.dataset.explore='true';
if(lab) document.title='未来之城 · '+(field?.name??'城市规划实验室');
createRoot(document.getElementById('root')!).render(atlas?<Atlas session={session} art={{architecture,spatialArchitecture}}/>:<Workbench session={session} artTrial={{architecture,spatialArchitecture}} />);
