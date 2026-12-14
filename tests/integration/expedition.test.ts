import {test} from 'node:test';
import assert from 'node:assert/strict';
import {levels,FIELD_SIZE} from '../../src/content/expedition.ts';
import {startExpedition} from '../../src/content/worlds.ts';
import {createSession} from '../../src/application/session.ts';
import {landAt} from '../../src/domain/map/grid.ts';
import {mission} from '../../src/domain/mission.ts';
import {landUse} from '../../src/domain/land-use.ts';
import type {Command} from '../../src/domain/construction.ts';

const saves=new Map<string,string>();
const storage={getItem:(k:string)=>saves.get(k)??null,setItem:(k:string,v:string)=>{saves.set(k,v);}};
for(const level of levels) test('field campaign '+level.id,()=>{
  startExpedition(level);
  const open=()=>createSession(storage,'free',true);
  let game=open();
  assert.equal(game.get().best,0);
  const lots=landUse(game.get().index,game.get().simulation).buildable;
  console.log(level.id,lots);
  assert.ok(lots>1600);
  const protectedLot=Array.from({length:FIELD_SIZE**2},(_,i)=>({x:i%FIELD_SIZE,y:Math.floor(i/FIELD_SIZE)}))
    .find(c=>landAt(c,FIELD_SIZE).reserve)!;
  assert.match(game.preview({type:'roads',cells:[protectedLot]}).reason,new RegExp(level.reserve));
  const commit=(cmd:Command)=>{
    const result=game.commit(cmd);
    assert.ok(result.ok,result.reason);
  };
  const build=(kind:Extract<Command,{type:'build'}>['kind'],x:number,y:number,facing:0|2=0)=>
    commit({type:'build',kind,anchor:{x,y},facing});
  build('school_local',9,21,2);
  build('shop_local',7,21,2);
  build('home_row',8,19);
  build('home_row',level.id==='ridge'?21:14,19);
  if(level.id==='ridge') commit({type:'bridge',cell:{x:18,y:20}});
  if(level.id==='rain'){build('park_local',14,21);build('park_local',21,21);}
  for(let i=0;i<10 && game.get().city.steadyDays!==2;i++)game.advanceDay();
  const state=game.get();
  assert.equal(state.city.steadyDays,2,JSON.stringify(mission(level,state.city,state.simulation)));
  assert.equal(state.best,0);
  game=open();
  assert.equal(game.get().city.steadyDays,2);
  commit({type:'demolish',cell:{x:9,y:21}});
  game.advanceDay();
  assert.equal(game.get().city.steadyDays,0);
  game.undo();game.undo();game.advanceDay();
  assert.equal(game.get().best,3);
  game.restart();
  assert.equal(open().get().best,3);
  assert.equal(open().get().city.day,0);
  assert.ok([...saves.keys()].every(k=>k.includes('field-v1')||k.includes('medal:v1')));
});
