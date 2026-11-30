import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession, type Session } from '../../src/application/session.ts';
import { cell } from '../../src/domain/map/grid.ts';
import { assessPreviousRound, compareWithoutBridges } from '../../src/domain/simulation.ts';
import { decode, encode, SAVE_KEY } from '../../src/persistence/save.ts';

function plan(session: Session, bridgeY: number, park = false) {
  assert.ok(session.commit({ type: 'roads', cells: [cell(14, 9), cell(15, 9)] }).ok);
  for (const x of [13, 15]) {
    assert.ok(session.commit({ type: 'build', kind: 'home_row', anchor: cell(x, 8), facing: 0 }).ok);
  }
  if (park) assert.ok(session.commit({ type: 'build', kind: 'park_local', anchor: cell(17, 10), facing: 0 }).ok);
  assert.ok(session.commit({ type: 'bridge', cell: cell(9, bridgeY) }).ok);
}

for (const route of [
  { name: 'north', y: 8, budget: 18, park: false, school: [13, 15], jobs: [11, 13], loss: 1.10, retention: 217.20 },
  { name: 'south', y: 11, budget: 8, park: true, school: [15, 17], jobs: [13, 15], loss: 0.70, retention: 217.90 },
]) {
  test(`GDD ${route.name} plan completes with its expected budget, travel distances and ecology`, () => {
    const storage = new Map<string, string>();
    const port = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => { storage.set(k, v); } };
    const session = createSession(port);
    assert.equal(session.submitPlan(), false);
    plan(session, route.y, route.park);
    const { simulation, city } = session.get();
    assert.equal(city.budget, route.budget);
    assert.equal(simulation.capacity, 72);
    assert.equal(simulation.task.eastCapacity, 48);
    assert.deepEqual(['b-1', 'b-2'].map((id) => simulation.school.homes.get(id)!.distance), route.school);
    assert.deepEqual(['b-1', 'b-2'].map((id) => simulation.homes.get(id)!.closestJob), route.jobs);
    assert.equal(simulation.ecology.bufferRatio, 0.95);
    assert.equal(simulation.ecology.bridgeRetentionLoss, route.loss);
    assert.equal(simulation.ecology.retention, route.retention);
    assert.equal(session.submitPlan(), false);
    for (const residents of [12, 24, 36]) {
      session.advanceDay();
      assert.equal(session.get().simulation.task.eastResidents, residents);
    }
    assert.equal(session.get().city.day, 3);
    assert.equal(session.get().simulation.school.ratio, 1);
    assert.equal(session.get().simulation.task.ready, true);
    assert.equal(session.get().simulation.jobs.employed, session.get().simulation.jobs.demand);
    assert.equal([...session.get().simulation.jobs.peakByBridge.values()][0], 18 / 24);
    assert.equal(assessPreviousRound(session.get().city)?.task.eastResidents, 24);
    assert.equal(compareWithoutBridges(session.get().city)?.school.served, 22);
    assert.equal(session.submitPlan(), true);

    const loaded = createSession(port);
    assert.deepEqual(loaded.get().city, session.get().city);
    assert.equal(loaded.get().simulation.score.total, session.get().simulation.score.total);
    assert.equal(loaded.get().city.completed, true);
    assert.equal(loaded.get().city.day, 3);
    assert.equal(loaded.get().simulation.task.ready, true);
    assert.equal(assessPreviousRound(loaded.get().city)?.task.eastResidents, 24);
    const corrupted = JSON.parse(storage.get(SAVE_KEY)!);
    corrupted.residents['b-1'] = 25;
    assert.throws(() => decode(JSON.stringify(corrupted)), /住宅人口超出容量/);
  });
}

test('round undo/redo and demolition keep population, bridge state and objectives consistent', () => {
  const session = createSession();
  plan(session, 8);
  session.advanceDay();
  session.undo();
  assert.equal(session.get().city.day, 0);
  assert.equal(session.get().simulation.task.eastResidents, 0);
  session.redo();
  assert.equal(session.get().simulation.task.eastResidents, 12);
  session.advanceDay();
  session.advanceDay();
  assert.ok(session.submitPlan());
  assert.ok(session.commit({ type: 'demolish', cell: cell(9, 8) }).ok);
  assert.equal(session.get().city.completed, false);
  assert.equal(session.get().simulation.school.homes.get('b-1')?.status, 'disconnected');
  assert.equal(session.get().simulation.task.eastResidents, 36);
  assert.equal(session.submitPlan(), false);
  session.advanceDay();
  assert.equal(session.get().simulation.task.eastResidents, 30);
  assert.ok(session.commit({ type: 'demolish', cell: cell(15, 8) }).ok);
  assert.equal(session.get().simulation.task.eastResidents, 15);
  session.undo();
  assert.equal(session.get().simulation.task.eastResidents, 30);
  session.restart();
  assert.equal(session.get().city.day, 0);
  assert.equal(session.get().city.budget, 100);
  assert.equal(session.get().canUndo, false);
});

test('version 2 resumes a built bridge at day zero with seed residents', () => {
  const session = createSession();
  plan(session, 8);
  const legacy = JSON.parse(encode(session.get().city));
  legacy.schemaVersion = 2;
  delete legacy.day;
  delete legacy.completed;
  delete legacy.residents;
  delete legacy.previousResidents;
  const migrated = decode(JSON.stringify(legacy));
  assert.deepEqual(migrated, session.get().city);
});

test('a different housing layout can pass under the same criteria', () => {
  const session = createSession();
  assert.ok(session.commit({ type: 'roads', cells: [cell(14, 9)] }).ok);
  assert.ok(session.commit({ type: 'build', kind: 'home_row', anchor: cell(13, 8), facing: 0 }).ok);
  assert.ok(session.commit({ type: 'build', kind: 'home_row', anchor: cell(13, 10), facing: 2 }).ok);
  assert.ok(session.commit({ type: 'bridge', cell: cell(9, 8) }).ok);
  for (let i = 0; i < 3; i++) session.advanceDay();
  assert.equal(session.get().city.budget, 20);
  assert.equal(session.submitPlan(), true);
});
