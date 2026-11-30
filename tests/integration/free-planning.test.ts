import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../../src/application/session.ts';
import { WORLDS } from '../../src/content/worlds.ts';
import { geometry } from '../../src/domain/buildings/geometry.ts';
import { cell, inside, key, landAt } from '../../src/domain/map/grid.ts';

test('free planning has viable districts, untrespassed shores and three workable bridge links', () => {
  const { roads, buildings, sites, size } = WORLDS.free;
  const roadIds = new Set(roads.map(key));
  for (const road of roads) assert.ok(inside(road, size) && !landAt(road, size).buffer && landAt(road, size).terrain !== 'water');
  for (const building of buildings) {
    const footprint = geometry(building.kind, building.anchor, building.facing);
    assert.ok(roadIds.has(key(footprint.access)));
    for (const lot of footprint.cells) assert.ok(!roadIds.has(key(lot)) && landAt(lot, size).terrain !== 'water');
  }
  assert.equal(size, 40);
  const session = createSession(undefined, 'free');
  assert.equal(session.get().index.banksConnected, false);
  for (const site of sites) assert.equal(session.commit({ type: 'bridge', cell: site.water[0] }).ok, true);
  assert.equal(session.get().index.banksConnected, true);
  assert.equal(session.get().city.bridges.length, 3);
});

test('outer blocks can be developed, and both mode saves stay independent', () => {
  const entries = new Map<string, string>();
  const port = { getItem: (id: string) => entries.get(id) ?? null, setItem: (id: string, text: string) => { entries.set(id, text); } };
  const free = createSession(port, 'free');
  const challenge = createSession(port);
  assert.equal(free.commit({ type: 'roads', cells: [cell(36, 31), cell(36, 32), cell(36, 33)] }).ok, true);
  assert.equal(free.commit({ type: 'build', kind: 'home_row', anchor: cell(35, 32), facing: 3 }).ok, true);
  assert.equal(free.commit({ type: 'build', kind: 'park_local', anchor: cell(39, 39), facing: 0 }).ok, true);
  assert.equal(free.commit({ type: 'roads', cells: [cell(40, 39)] }).ok, false);
  assert.equal(challenge.commit({ type: 'roads', cells: [cell(14, 9)] }).ok, true);
  assert.deepEqual(createSession(port, 'free').get().city, free.get().city);
  assert.deepEqual(createSession(port).get().city, challenge.get().city);
  assert.equal(challenge.get().city.budget, 98);
});
