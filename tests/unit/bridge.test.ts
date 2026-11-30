import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGE_SITES } from '../../src/content/riverbanks.ts';
import { deriveCity, initialCity } from '../../src/domain/city.ts';
import { evaluate, type Command } from '../../src/domain/construction.ts';
import { cell, key, landAt } from '../../src/domain/map/grid.ts';
import { buildNetwork, roadDistance } from '../../src/domain/roads/network.ts';

const [north, south] = BRIDGE_SITES;
const northCommand = { type: 'bridge', cell: cell(9, 8) } as const;

test('bridge validation checks candidate, end roads, conflicts, and budget', () => {
  const city = initialCity();
  const check = (input = city, command: Command = northCommand) => evaluate(input, deriveCity(input), command);
  assert.match(check(city, { type: 'bridge', cell: cell(9, 9) }).reason, /只能在标出的/);
  assert.match(check(city, { type: 'bridge', cell: north.west }).reason, /只能在标出的/);
  const withoutWest = { ...city, roads: city.roads.filter((road) => key(road) !== key(north.west)) };
  assert.match(check(withoutWest).reason, /西岸端点缺少道路/);
  const withoutEither = { ...withoutWest, roads: withoutWest.roads.filter((road) => key(road) !== key(north.east)) };
  assert.match(check(withoutEither).reason, /西岸、东岸端点缺少道路/);
  const conflicting = { ...city, roads: [...city.roads, { ...north.abutments[0], locked: false, paid: 2 }] };
  assert.match(check(conflicting).reason, /与现有设施重叠/);
  const insufficient = check({ ...city, budget: 33 });
  assert.equal(insufficient.ok, false);
  assert.equal(insufficient.cost, 34);
  assert.match(insufficient.reason, /建设点不足/);
  const exact = check({ ...city, budget: 34 });
  assert.ok(exact.ok);
  assert.equal(exact.city.budget, 0);
  assert.strictEqual(exact.city.roads, city.roads);
  assert.equal(check(exact.city).ok, false);
  assert.match(check(exact.city).reason, /此桥位已建桥/);
  assert.equal(landAt(north.water[0]).terrain, 'water');
});

test('bridge edges are reciprocal, axial and reconnect when an endpoint returns', () => {
  const { roads } = initialCity();
  const sideRoad = { ...cell(8, 7), locked: false, paid: 2 };
  const graph = buildNetwork([...roads, sideRoad], [north]);
  const ids = [north.west, ...north.cells, north.east].map(key);
  for (let i = 0; i < ids.length - 1; i++) {
    assert.equal(graph.get(ids[i])?.neighbors.get('east'), ids[i + 1]);
    assert.equal(graph.get(ids[i + 1])?.neighbors.get('west'), ids[i]);
  }
  assert.equal(graph.get(key(sideRoad))?.neighbors.has('south'), false);
  assert.equal(graph.get(ids[1])?.neighbors.has('north'), false);
  assert.equal(roadDistance(graph, north.west, north.east), 5);
  const disconnected = buildNetwork(roads.filter((r) => key(r) !== key(north.west)), [north]);
  assert.equal(disconnected.get(ids[1])?.neighbors.has('west'), false);
  assert.equal(disconnected.get(ids[4])?.neighbors.get('east'), ids[5]);
  assert.equal(roadDistance(disconnected, cell(7, 9), north.east), null);
  assert.equal(roadDistance(buildNetwork(roads, [north]), cell(7, 9), north.east), 6);
  assert.equal(roadDistance(buildNetwork(roads), south.west, south.east), null);
});
