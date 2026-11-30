import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../../src/application/session.ts';
import type { Mode } from '../../src/content/worlds.ts';
import { buildingFootprint } from '../../src/domain/buildings/geometry.ts';
import { landUse, landUseExamples } from '../../src/domain/land-use.ts';
import { decode, encode, saveKey, spatialSaveKey } from '../../src/persistence/save.ts';

for (const mode of ['challenge','free'] as const) {
  test(`spatial migration preserves ${mode} v1, v2 and v3 footprints and save budgets`, () => {
    const old=createSession(undefined,mode);
    const x=mode==='challenge'?16:27;
    const y=mode==='challenge'?4:38;
    assert.equal(old.commit({type:'build',kind:'school_local',anchor:{x,y},facing:0}).ok,true);
    const oldCity=old.get().city;
    const json=JSON.parse(encode(oldCity));
    for (const schemaVersion of [1,2,3]) {
      const raw=JSON.stringify({...json,schemaVersion});
      const migrated=decode(raw,mode,true);
      assert.equal(migrated.budget,oldCity.budget);
      assert.deepEqual(migrated.buildings,oldCity.buildings);
      assert.equal(buildingFootprint(migrated.buildings.at(-1)!).cells.length,1);
      const stored=encode(migrated);
      assert.equal(JSON.parse(stored).schemaVersion,4);
      assert.deepEqual(decode(stored,mode,true),migrated);
      assert.throws(()=>decode(stored,mode));
    }
  });
}

test('v4 roundtrip retains mixed classic and expanded lots, and modified expansion reports damage', () => {
  const initial=createSession(undefined,'free');
  initial.commit({type:'build',kind:'shop_local',anchor:{x:38,y:39},facing:0});
  const bag=new Map([[spatialSaveKey('free'),encode(initial.get().city)],[saveKey('free'),'untouched']]);
  const storage={getItem:(k:string)=>bag.get(k)??null,setItem:(k:string,v:string)=>{bag.set(k,v);}};
  const session=createSession(storage,'free',true);
  assert.equal(session.commit({type:'build',kind:'school_local',anchor:{x:11,y:16},facing:0}).ok,true);
  const decoded=decode(bag.get(spatialSaveKey('free'))!,'free',true);
  assert.deepEqual(decoded,session.get().city);
  const data=JSON.parse(encode(decoded));
  data.buildings.reverse();
  assert.equal(buildingFootprint(decode(JSON.stringify(data),'free',true).buildings.at(-1)!).cells.length,1);
  data.buildings.at(-1).anchor={x:39,y:39};
  data.buildings.at(-1).footprint='expanded';
  const broken=JSON.stringify(data);
  bag.set(spatialSaveKey('free'),broken);
  const recovery=createSession(storage,'free',true);
  assert.match(recovery.get().saveStatus,/边界/);
  recovery.advanceDay();
  assert.equal(bag.get(spatialSaveKey('free')),broken);
  assert.equal(bag.get(saveKey('free')),'untouched');
});

test('v4 reports road and building collisions with coordinates and validates the scenario', () => {
  const session=createSession(undefined,'free',true);
  assert.equal(session.commit({type:'build',kind:'school_local',anchor:{x:11,y:16},facing:0}).ok,true);
  const data=JSON.parse(encode(session.get().city));
  assert.throws(()=>decode(JSON.stringify({...data,roads:[{x:12,y:17}]}),'free',true),/道路.*12, 17.*重叠/);
  const buildings=[...data.buildings,{...data.buildings[0],id:'b-2'}];
  assert.throws(()=>decode(JSON.stringify({...data,nextId:3,buildings}),'free',true),/b-2.*重叠/);
  assert.throws(()=>decode(JSON.stringify(data),'challenge' as Mode,true),/不兼容/);
});

test('land indicators count multicell lots without counting buffers, roads and private yards as public parks', () => {
  const session=createSession(undefined,'free',true);
  const before=landUse(session.get().index,session.get().simulation);
  assert.equal(session.commit({type:'build',kind:'school_local',anchor:{x:11,y:16},facing:0}).ok,true);
  assert.equal(session.commit({type:'build',kind:'park_local',anchor:{x:28,y:22},facing:2}).ok,true);
  const after=landUse(session.get().index,session.get().simulation);
  assert.equal(after.buildable,before.buildable);
  assert.equal(after.buildings-before.buildings,16);
  assert.equal(after.schools-before.schools,16);
  assert.equal(after.parks-before.parks,9);
  assert.equal(after.schoolCapacity-before.schoolCapacity,72);
  assert.equal(after.coverage,after.buildings/after.buildable);
  assert.equal(after.parkPerPerson,after.parks/after.population);
  assert.deepEqual(landUseExamples.map(x=>[x.capacity,x.road,x.served]),[[192,10,72],[216,10,72]]);
});
