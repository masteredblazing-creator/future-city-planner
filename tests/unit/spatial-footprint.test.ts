import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../../src/application/session.ts';
import { buildingFootprint, geometry, type Facing } from '../../src/domain/buildings/geometry.ts';

test('spatial lots have distinct sizes, rotate their entrance, and retain legacy footprints', () => {
  const anchor={x:22,y:12};
  const access=[{x:23,y:16},{x:21,y:13},{x:24,y:11},{x:26,y:14}];
  for (const facing of [0,1,2,3] as const) {
    const school=geometry('school_local',anchor,facing,true);
    assert.equal(school.cells.length,16);
    assert.deepEqual(school.access,access[facing]);
    assert.ok(school.cells.some(c=>c.x===school.entrance.x&&c.y===school.entrance.y));
    assert.equal(geometry('school_local',anchor,facing).cells.length,1);
    assert.equal(geometry('park_local',anchor,facing,true).cells.length,9);
    assert.equal(geometry('shop_local',anchor,facing,true).cells.length,4);
  }
  for(const [facing,width,height] of [[0,2,1],[1,1,2]] as const) {
    const lot=geometry('home_row',anchor,facing as Facing);
    assert.deepEqual([lot.width,lot.height],[width,height]);
  }
});

test('preview and commit share multicell barriers, entrance access, demolition, refund and history', () => {
  const session=createSession(undefined,'free',true);
  const place=(kind:'school_local'|'home_midrise'|'park_local',x:number,y:number)=>({type:'build',kind,anchor:{x,y},facing:0} as const);
  assert.match(session.preview(place('school_local',38,1)).reason,/边界/);
  assert.match(session.preview(place('school_local',16,1)).reason,/缓冲带|河面/);
  assert.match(session.preview(place('school_local',22,18)).reason,/道路|重叠/);
  const school=place('school_local',11,16);
  assert.equal(session.preview(school).cells.length,16);
  assert.equal(session.commit(school).ok,true);
  const built=session.get().index.occupancy.get('14,19')!;
  assert.equal(built.kind,'school_local');
  assert.equal(buildingFootprint(built).access.y,20);
  assert.equal(session.get().simulation.school.schools.get(built.id)?.capacity,72);
  assert.match(session.preview(place('park_local',13,14)).reason,/重叠/);
  assert.equal(session.commit({type:'rotate',id:built.id}).ok,true);
  assert.equal(session.get().index.occupancy.get('14,19')?.facing,1);
  assert.equal(session.commit({type:'demolish',cell:{x:14,y:19}}).cost,-11);
  assert.equal(session.get().city.budget,909);
  session.undo();
  assert.equal(session.get().index.occupancy.get('14,19')?.id,built.id);
  session.redo();
  assert.equal(session.get().index.occupancy.has('14,19'),false);
  assert.equal(session.commit({type:'bridge',cell:{x:18,y:20}}).ok,true);
  assert.match(session.preview(place('school_local',17,20)).reason,/桥梁/);
  assert.equal(createSession(undefined,'free').preview(place('home_midrise',29,2)).ok,false);
});
