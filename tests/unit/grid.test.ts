import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGE_SITES, SEED_ROADS } from '../../src/content/riverbanks.ts';
import { geometry, nextFacing, type Facing } from '../../src/domain/buildings/geometry.ts';
import { cell, DIRECTIONS, inside, key, landAt, SIZE, STEPS } from '../../src/domain/map/grid.ts';
import { buildNetwork, roadShape, roadStroke } from '../../src/domain/roads/network.ts';
import { gridPoint, pickCell, project, tileCenter } from '../../src/rendering/isometric/projection.ts';

test('all 400 centers round-trip, with explicit exterior and edge coordinates', () => {
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const c = cell(x, y);
    assert.deepEqual(pickCell(tileCenter(c)), c);
    assert.deepEqual(gridPoint(project(x, y)), c);
  }
  assert.deepEqual(pickCell(project(3, 2)), cell(3, 2));
  assert.equal(inside(pickCell(project(-0.1, 0.8))), false);
  assert.equal(inside(pickCell(project(20, 19.5))), false);
});

test('the river, buffer and bridge endpoints match the fixed scenario', () => {
  const map = Array.from({ length: 400 }, (_, i) => landAt(cell(i % SIZE, Math.floor(i / SIZE))));
  assert.equal(map.filter((land) => land.terrain === 'water').length, 40);
  assert.equal(map.filter((land) => land.buffer).length, 40);
  assert.deepEqual(map.filter((land) => land.terrain === 'sand').length, 2);
  for (const site of BRIDGE_SITES) {
    assert.ok(site.abutments.every((c) => landAt(c).buffer));
    assert.ok(site.water.every((c) => landAt(c).terrain === 'water'));
    assert.ok([site.west, site.east].every((c) => SEED_ROADS.some((r) => key(r) === key(c))));
  }
});

test('the row house changes actual footprint and rotates its entry through all four faces', () => {
  const anchor = cell(13, 8);
  const expected = [
    [2, 1, 'south', cell(13, 9)],
    [1, 2, 'west', cell(12, 8)],
    [2, 1, 'north', cell(14, 7)],
    [1, 2, 'east', cell(14, 9)],
  ];
  let facing: Facing = 0;
  for (const [width, height, direction, access] of expected) {
    const result = geometry('home_row', anchor, facing);
    assert.deepEqual([result.width, result.height, result.direction, result.access], [width, height, direction, access]);
    assert.equal(new Set(result.cells.map(key)).size, 2);
    facing = nextFacing(facing);
  }
  assert.equal(facing, 0);
});

test('all 16 road masks, reciprocal adjacency, and diagonal exclusion', () => {
  const kinds = new Set<string>();
  for (let mask = 0; mask < 16; mask++) {
    const neighbors = DIRECTIONS.flatMap((d, i) => mask & (1 << i) ? [STEPS[d]] : []);
    const graph = buildNetwork([cell(0, 0), cell(1, 1), ...neighbors].map((c) => ({ ...c, paid: 2, locked: false })));
    const center = graph.get('0,0')!;
    assert.equal(center.mask, mask);
    for (const id of center.neighbors.values()) assert.ok([...graph.get(id)!.neighbors.values()].includes('0,0'));
    assert.ok(![...center.neighbors.values()].includes('1,1'));
    kinds.add(roadShape(mask));
  }
  assert.equal(kinds.size, 6);
  assert.deepEqual(roadStroke(cell(3, 4), cell(0, 8), 'x'), [cell(3, 4), cell(2, 4), cell(1, 4), cell(0, 4)]);
});
