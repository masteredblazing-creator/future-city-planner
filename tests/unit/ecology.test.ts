import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveCity, initialCity } from '../../src/domain/city.ts';
import { evaluate, type Command } from '../../src/domain/construction.ts';
import { calculateEcology } from '../../src/domain/ecology.ts';
import { cell } from '../../src/domain/map/grid.ts';

test('park replacement, bridge surfaces and removals follow GDD terrain values', () => {
  let city = initialCity();
  const ecology = () => calculateEcology(deriveCity(city));
  const apply = (command: Command) => {
    const result = evaluate(city, deriveCity(city), command);
    assert.ok(result.ok);
    city = result.city;
  };
  const before = ecology();
  assert.equal(before.landCells, 360);
  assert.equal(before.bufferTotal, 40);
  apply({ type: 'build', kind: 'park_local', anchor: cell(17, 10), facing: 0 });
  const park = ecology();
  assert.equal(park.greenRatio, before.greenRatio);
  assert.equal(park.retention, before.retention + 0.30);
  assert.ok(park.sealedRatio < before.sealedRatio);
  assert.ok(park.localQuality([cell(17, 9)]) > before.localQuality([cell(17, 9)]));
  apply({ type: 'bridge', cell: cell(9, 11) });
  assert.equal(ecology().landCells, 360);
  assert.equal(ecology().bufferOccupied, 2);
  assert.equal(ecology().bufferRatio, 0.95);
  assert.equal(ecology().bridgeRetentionLoss, 0.70);
  apply({ type: 'bridge', cell: cell(9, 8) });
  assert.equal(ecology().bufferRatio, 0.90);
  assert.equal(ecology().bridgeRetentionLoss, 1.80);
  for (const target of [cell(8, 8), cell(11, 11), cell(17, 10)]) apply({ type: 'demolish', cell: target });
  assert.equal(ecology().retention, before.retention);
  assert.equal(ecology().bufferRatio, 1);
  assert.equal(ecology().greenRatio, before.greenRatio);
});
