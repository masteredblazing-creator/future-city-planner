import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveCity, initialCity } from '../../src/domain/city.ts';
import type { Building, Facing } from '../../src/domain/buildings/geometry.ts';
import { cell } from '../../src/domain/map/grid.ts';
import { advanceCity, assessCity } from '../../src/domain/simulation.ts';

function building(id: string, kind: Building['kind'], x: number, y: number, facing: Facing, residents = 0): Building {
  return { id, kind, anchor: cell(x, y), facing, residents, paid: 0, locked: false };
}

test('school and shop assignments respect capacities and reachable, stable routes', () => {
  const city = { ...initialCity(),
    roads: Array.from({ length: 8 }, (_, x) => ({ ...cell(x, 5), locked: false, paid: 0 })),
    buildings: [building('school', 'school_local', 0, 6, 2), building('shop', 'shop_local', 1, 6, 2),
      ...Array.from({ length: 8 }, (_, x) => building(`home-${x}`, 'home_small', x, 4, 0, 12))],
  };
  const stats = assessCity(city);
  assert.equal(stats.school.ratio, 0.75);
  assert.equal(stats.school.schools.get('school')?.served, 72);
  assert.equal(stats.school.homes.get('home-0')?.status, 'covered');
  assert.equal(stats.school.homes.get('home-7')?.status, 'capacity');
  assert.equal(stats.jobs.jobs, 24);
  assert.equal(stats.jobs.demand, 48);
  assert.equal(stats.jobs.employed, 24);
  assert.equal(stats.jobs.gap, 24);
  assert.equal(stats.jobs.shops.get('shop')?.filled, 24);
  assert.ok(stats.score.total !== null);
  assert.ok(stats.score.stress! < stats.school.ratio!);
  const reversed = assessCity({ ...city, buildings: [...city.buildings].reverse() });
  assert.deepEqual(reversed.jobs.traffic, stats.jobs.traffic);
  assert.deepEqual(reversed.school.homes, stats.school.homes);
});

test('the school distinguishes far, disconnected, detour, potential and missing', () => {
  const roads = Array.from({ length: 10 }, (_, n) => [cell(1, n + 2), cell(3, n + 2)]).flat();
  const city = { ...initialCity(),
    roads: [...roads, cell(2, 11)].map((c) => ({ ...c, locked: false, paid: 0 })),
    buildings: [building('school', 'school_local', 3, 1, 0),
      building('detour', 'home_small', 1, 1, 0, 4), building('near', 'home_small', 4, 1, 0, 4),
      building('far', 'home_small', 18, 18, 0, 4), building('potential', 'home_small', 3, 3, 2)],
  };
  const { school } = assessCity(city);
  assert.equal(school.homes.get('detour')?.distance, 22);
  assert.equal(school.homes.get('detour')?.status, 'detour');
  assert.equal(school.homes.get('near')?.status, 'disconnected');
  assert.equal(school.homes.get('far')?.status, 'far');
  assert.equal(school.homes.get('potential')?.status, 'potential');
  assert.equal(school.homes.get('potential')?.served, 0);
  assert.equal(assessCity({ ...city, buildings: city.buildings.slice(1) }).school.homes.get('near')?.status, 'missing');
});

test('population does not grow off the network and declines gradually after losing access', () => {
  const city = { ...initialCity(), buildings: [...initialCity().buildings,
    building('off-road', 'home_row', 16, 16, 0, 20), building('empty', 'home_small', 16, 17, 0)] };
  const assessment = assessCity(city, deriveCity(city));
  assert.equal(assessment.homes.get('off-road')?.target, 0);
  assert.equal(assessment.homes.get('off-road')?.workIssue, 'disconnected');
  assert.equal(assessment.jobs.employed, 10);
  const next = advanceCity(city, assessment);
  assert.equal(next.buildings.find(({ id }) => id === 'off-road')?.residents, 17);
  assert.equal(next.buildings.find(({ id }) => id === 'empty')?.residents, 0);
  assert.equal(next.previousResidents?.['off-road'], 20);
  let repeated = initialCity();
  for (let day = 0; day < 10; day++) repeated = advanceCity(repeated, assessCity(repeated));
  const stats = assessCity(repeated);
  assert.equal(repeated.day, 10);
  assert.equal(stats.homes.get('west-home-1')?.residents, stats.homes.get('west-home-1')?.target);
  assert.ok(stats.homes.get('west-home-1')!.residents <= 12);
});
