import test from 'node:test';
import assert from 'node:assert/strict';
import {defense} from '../../src/domain/defense.ts';
import {createSession} from '../../src/application/session.ts';
import {startExpedition} from '../../src/content/worlds.ts';
import {levels} from '../../src/content/expedition.ts';
import {chapters,experiment} from '../../src/domain/experiment.ts';
import {key,landAt} from '../../src/domain/map/grid.ts';

const records=new Map<string,string>();
const port={getItem:(k:string)=>records.get(k)??null,setItem:(k:string,v:string)=>records.set(k,v)};
for(const level of levels)test('studio · '+level.id,()=>{
  startExpedition(level,true);
  const open=()=>createSession(port,'free',true);
  let s=open();
  const check=()=>experiment(level,s.get().city,s.get().simulation);
  assert.equal(check().ready,false);
  for(const b of s.get().city.buildings){
    assert.ok(!landAt(b.anchor,52).reserve && !s.get().index.network.has(key(b.anchor)));
  }
  if(level.id==='rain')assert.deepEqual(check().closed,[12,26]);
  if(level.id==='snow')assert.ok(check().school.served<s.get().simulation.school.served);
  for(const cmd of chapters[level.id].plan){
    const r=s.commit(cmd);
    assert.ok(r.ok,r.reason);
    if(level.id==='ridge' && cmd.type==='bridge')assert.ok(check().school.served<s.get().simulation.school.served);
    if(level.id==='rain' && cmd.type==='build' && cmd.anchor.x===14)assert.deepEqual(check().closed,[26]);
  }
  for(let i=0;i<6 && !s.get().best;i++)s.advanceDay();
  assert.equal(s.get().best,3,JSON.stringify(check().checks));
  const challenge=defense(level,s.get().city)!;
  assert.ok(challenge.after>challenge.base);
  assert.equal(new Set(challenge.choices).size,3);
  assert.ok(challenge.choices.includes(challenge.after));
  s=open();
  assert.equal(check().stars,3);
  s.commit({type:'build',kind:'home_small',anchor:{x:32,y:19},facing:0});
  assert.equal(s.get().city.steadyDays,0);
  s.undo();
  assert.equal(check().stars,3);
  s.restart();
  assert.equal(open().get().best,3);
  assert.ok([...records.keys()].every(k=>k.includes('studio')));
});
