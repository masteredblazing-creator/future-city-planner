import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../../src/application/session.ts';
import {startExpedition} from '../../src/content/worlds.ts';
import {levels} from '../../src/content/expedition.ts';
import {experiment} from '../../src/domain/experiment.ts';
import {travelRoutes} from '../../src/rendering/isometric/journeys.ts';

test('street activity follows actual assignments, reroutes on bridge closure and survives undo',()=>{
  const level=levels.find(l=>l.id==='ridge')!;
  startExpedition(level,true);
  const s=createSession(undefined,'free',true);
  const routes=()=>travelRoutes(s.get().index,s.get().simulation);
  const initial=routes();
  assert.ok(!initial.some(r=>r.path.some(p=>p.z)));
  assert.ok(s.commit({type:'bridge',cell:{x:18,y:20}}).ok);
  const {simulation,city,index}=s.get();
  const built=routes();
  for(const walk of [true,false])assert.ok(built.some(r=>r.walk===walk&&r.path.some(p=>p.z===8)));
  for(const [flows,total] of [[simulation.jobs.journeys,simulation.jobs.employed],[simulation.school.journeys,simulation.school.served]] as const){
    assert.equal(flows.reduce((sum,j)=>sum+j.count,0),total);
    for(const j of flows)assert.ok(j.path.every(p=>index.network.has(p)));
  }
  const closure=experiment(level,city,simulation);
  assert.ok(closure.jobs.employed<simulation.jobs.employed);
  assert.ok(!travelRoutes(index,closure).some(r=>r.path.some(p=>p.z)));
  assert.deepEqual(routes(),built);
  s.undo();assert.deepEqual(routes(),initial);
  s.redo();assert.deepEqual(routes(),built);
  s.advanceDay();
  assert.equal(s.get().simulation.jobs.employed,s.get().simulation.jobs.journeys.reduce((n,j)=>n+j.count,0));
});
