import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../../src/application/session.ts';
import { BUILDINGS, BUILDING_IDS } from '../../src/content/buildings.ts';
import { cell, key } from '../../src/domain/map/grid.ts';
import { roadShape } from '../../src/domain/roads/network.ts';
import { decode, encode, SAVE_KEY, SAVE_VERSION } from '../../src/persistence/save.ts';

function fakeStorage() {
  const store = new Map<string, string>();
  return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
}

test('all five definitions build, charge the correct amount, and can be selected', () => {
  const session = createSession();
  let available = 100;
  BUILDING_IDS.forEach((kind, i) => {
    const anchor = cell(14 + (i % 2) * 3, 2 + Math.floor(i / 2) * 3);
    const order = { type: 'build', kind, anchor, facing: 0 } as const;
    const preview = session.preview(order);
    assert.equal(preview.ok, true);
    assert.equal(session.get().city.budget, available);
    assert.deepEqual(session.commit(order), preview);
    available -= BUILDINGS[kind].cost;
    assert.equal(session.get().city.budget, available);
    session.select(anchor);
    assert.equal(session.selectedBuilding()?.kind, kind);
  });
});

test('a multi-cell building rotates atomically and demolition refunds once from either cell', () => {
  const session = createSession();
  session.commit({ type: 'build', kind: 'home_row', anchor: cell(15, 12), facing: 0 });
  session.select(cell(16, 12));
  const id = session.selectedBuilding()!.id;
  for (const expected of [1, 2, 3, 0]) {
    assert.equal(session.commit({ type: 'rotate', id }).ok, true);
    assert.equal(session.selectedBuilding()?.id, id);
    assert.equal(session.selectedBuilding()?.facing, expected);
    const other = expected % 2 === 1 ? '15,13' : '16,12';
    assert.equal(session.get().index.occupancy.get(other)?.id, id);
  }
  session.commit({ type: 'roads', cells: [cell(15, 13)] });
  const before = session.get().city;
  assert.equal(session.commit({ type: 'rotate', id }).ok, false);
  assert.strictEqual(session.get().city, before);
  assert.equal(session.commit({ type: 'demolish', cell: cell(16, 12) }).ok, true);
  assert.equal(session.get().city.budget, 87);
  assert.equal(session.commit({ type: 'demolish', cell: cell(15, 12) }).ok, false);
  assert.equal(session.get().city.budget, 87);
  assert.ok(!session.get().index.occupancy.has('16,12'));
});

test('roads reuse existing tiles, update intersections and reject an entire blocked stroke', () => {
  const session = createSession();
  const roads = [cell(13, 9), cell(14, 9), cell(15, 9)];
  session.commit({ type: 'roads', cells: roads });
  assert.equal(session.get().city.budget, 96);
  assert.equal(session.commit({ type: 'roads', cells: roads }).ok, true);
  assert.equal(session.get().city.budget, 96);
  session.commit({ type: 'roads', cells: [cell(14, 8)] });
  assert.equal(roadShape(session.get().index.network.get('14,9')!.mask), 'T 字路口');
  session.commit({ type: 'demolish', cell: cell(14, 8) });
  assert.equal(roadShape(session.get().index.network.get('14,9')!.mask), '直线道路');
  assert.equal(session.get().city.budget, 95);
  const before = session.get().city;
  assert.equal(session.commit({ type: 'roads', cells: [cell(7, 8), cell(8, 8), cell(9, 8)] }).ok, false);
  assert.equal(session.commit({ type: 'roads', cells: [cell(3, 8), cell(4, 8)] }).ok, false);
  assert.strictEqual(session.get().city, before);
  assert.ok(!session.get().index.network.has(key(cell(3, 8))));
});

test('illegal placement, immutable scenario objects and low budget leave state intact', () => {
  const session = createSession();
  const initial = session.get().city;
  const invalid = [cell(19, 2), cell(8, 5), cell(9, 5), cell(4, 8), cell(4, 9)];
  for (const anchor of invalid) {
    const order = { type: 'build', kind: 'home_row', anchor, facing: 0 } as const;
    assert.equal(session.preview(order).ok, false);
    assert.equal(session.commit(order).ok, false);
  }
  assert.equal(session.commit({ type: 'demolish', cell: cell(4, 9) }).ok, false);
  assert.equal(session.commit({ type: 'demolish', cell: cell(4, 10) }).ok, false);
  assert.strictEqual(session.get().city, initial);
  for (let i = 0; i < 4; i++) session.commit({ type: 'build', kind: 'school_local', anchor: cell(14 + i, 2), facing: 0 });
  assert.equal(session.get().city.budget, 12);
  assert.equal(session.commit({ type: 'build', kind: 'home_row', anchor: cell(13, 3), facing: 0 }).ok, false);
  assert.equal(session.get().city.budget, 12);
});

test('undo, redo and versioned reload preserve totals and reconstruct the graph and indexes', () => {
  const storage = fakeStorage();
  const session = createSession(storage);
  session.commit({ type: 'roads', cells: [cell(14, 9), cell(15, 9)] });
  session.commit({ type: 'build', kind: 'home_row', anchor: cell(14, 8), facing: 0 });
  session.undo();
  assert.equal(session.get().city.budget, 96);
  session.redo();
  assert.equal(session.get().city.budget, 74);
  const refreshed = createSession(storage);
  assert.deepEqual(refreshed.get().city, session.get().city);
  assert.equal(refreshed.get().index.occupancy.get('15,8')?.id, 'b-1');
  assert.equal(refreshed.get().index.network.get('14,9')?.mask, 10);
  assert.equal(JSON.parse(storage.getItem(SAVE_KEY)!).schemaVersion, SAVE_VERSION);
  assert.throws(() => decode(encode(refreshed.get().city).replace(`"schemaVersion":${SAVE_VERSION}`, '"schemaVersion":99')));
  storage.setItem(SAVE_KEY, '{"bad":true}');
  assert.equal(createSession(storage).get().city.budget, 100);
  assert.equal(storage.getItem(SAVE_KEY), '{"bad":true}');
});

test('a failed browser storage write does not lose the active city', () => {
  const session = createSession({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  assert.equal(session.commit({ type: 'roads', cells: [cell(14, 9)] }).ok, true);
  assert.equal(session.get().city.budget, 98);
  assert.equal(session.get().saveStatus, '本地写入失败');
});
