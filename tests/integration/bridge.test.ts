import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../../src/application/session.ts';
import { BRIDGE_SITES } from '../../src/content/riverbanks.ts';
import { cell, key } from '../../src/domain/map/grid.ts';
import { roadDistance } from '../../src/domain/roads/network.ts';
import { decode, encode, SAVE_KEY, SAVE_VERSION } from '../../src/persistence/save.ts';

const [north, south] = BRIDGE_SITES;
const northCommand = { type: 'bridge', cell: cell(9, 8) } as const;

test('build, undo, redo, reload and demolish recreate both topology and budget', () => {
  const stored = new Map<string, string>();
  const storage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) };
  const session = createSession(storage);
  const original = session.get();
  const preview = session.preview(northCommand);
  assert.ok(preview.ok);
  assert.strictEqual(session.get(), original);
  assert.deepEqual(session.commit(northCommand), preview);
  assert.equal(session.get().city.budget, 66);
  assert.equal(session.get().index.banksConnected, true);
  assert.equal(session.get().index.network.get(key(north.west))?.mask, 7);
  assert.equal(session.commit(northCommand).ok, false);
  session.undo();
  assert.equal(session.get().city.budget, 100);
  assert.equal(session.get().index.banksConnected, false);
  session.redo();
  assert.equal(session.get().city.budget, 66);
  assert.equal(createSession(storage).get().index.banksConnected, true);
  assert.deepEqual(createSession(storage).get().city.bridges, [{ siteId: 'bridge_north', paid: 34 }]);
  assert.equal(session.commit({ type: 'demolish', cell: north.abutments[1] }).cost, -17);
  assert.equal(session.get().city.budget, 83);
  assert.equal(session.get().index.banksConnected, false);
  assert.equal(session.get().index.network.get(key(north.west))?.mask, 5);
  assert.ok(north.cells.every((c) => !session.get().index.network.has(key(c))));
  assert.deepEqual(session.get().city.roads, original.city.roads);
  assert.equal(createSession(storage).get().index.banksConnected, false);
  session.undo();
  assert.equal(session.get().index.banksConnected, true);
  session.redo();
  assert.equal(session.get().index.banksConnected, false);
});

test('demolishing one bridge preserves the other route until both are removed', () => {
  const session = createSession();
  assert.ok(session.commit(northCommand).ok);
  assert.ok(session.commit({ type: 'bridge', cell: south.abutments[0] }).ok);
  assert.equal(session.get().city.budget, 32);
  assert.ok(session.commit({ type: 'demolish', cell: north.water[1] }).ok);
  const { network, banksConnected } = session.get().index;
  assert.ok(banksConnected);
  assert.equal(roadDistance(network, north.west, north.east), 11);
  assert.ok(session.commit({ type: 'demolish', cell: south.water[0] }).ok);
  assert.equal(session.get().index.banksConnected, false);
  assert.equal(session.get().city.budget, 66);
});

test('version 1 restores ordinary buildings and roads, then writes version 2 with bridge instances', () => {
  const legacy = JSON.stringify({
    schemaVersion: 1, scenarioId: 'two-riverbank-communities', budget: 86, nextId: 2,
    buildings: [{ id: 'b-1', kind: 'home_small', anchor: cell(14, 8), facing: 0 }], roads: [cell(14, 9)],
  });
  let saved: string | null = legacy;
  const session = createSession({
    getItem: () => saved,
    setItem: (key, value) => { assert.equal(key, SAVE_KEY); saved = value; },
  });
  assert.deepEqual(session.get().city.bridges, []);
  assert.equal(session.get().index.occupancy.get('14,8')?.id, 'b-1');
  assert.equal(session.get().index.network.get('14,9')?.kind, 'road');
  assert.equal(session.get().city.budget, 86);
  assert.equal(saved, legacy);
  assert.ok(session.commit(northCommand).ok);
  assert.equal(JSON.parse(saved!).schemaVersion, SAVE_VERSION);
  assert.deepEqual(decode(saved!), session.get().city);
  const invalid = JSON.parse(encode(session.get().city));
  invalid.bridges.push(invalid.bridges[0]);
  assert.throws(() => decode(JSON.stringify(invalid)), /已建桥/);
  invalid.bridges = [{ siteId: 'bridge_east', paid: 34 }];
  assert.throws(() => decode(JSON.stringify(invalid)), /桥位/);
});
