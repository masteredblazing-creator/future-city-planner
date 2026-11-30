import type { CityIndex } from './city.ts';
import { cell, inside, key, landAt, type Cell } from './map/grid.ts';

const SURFACES = {
  grass: { green: 1, sealed: 0.20, retention: 0.65, habitat: 0.70 },
  sand: { green: 0, sealed: 0.35, retention: 0.45, habitat: 0.45 },
  building: { green: 0, sealed: 0.85, retention: 0.15, habitat: 0.35 },
  road: { green: 0, sealed: 0.95, retention: 0.05, habitat: 0.25 },
  abutment: { green: 0, sealed: 0.90, retention: 0.10, habitat: 0.25 },
  park: { green: 1, sealed: 0.10, retention: 0.95, habitat: 0.90 },
} as const;
type Surface = keyof typeof SURFACES;

export function calculateEcology(index: CityIndex) {
  const { size } = index.world;
  const surfaces = new Map<string, Surface>();
  let green = 0;
  let sealed = 0;
  let retention = 0;
  let bufferTotal = 0;
  let bufferOccupied = 0;
  let bridgeRetentionLoss = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const id = key(cell(x, y));
    const land = landAt(cell(x, y), size);
    if (land.terrain === 'water') continue;
    const building = index.occupancy.get(id);
    const road = index.network.get(id);
    const surface: Surface = building ? (building.kind === 'park_local' ? 'park' : 'building')
      : road ? (road.kind === 'bridge' ? 'abutment' : 'road') : land.terrain;
    surfaces.set(id, surface);
    const values = SURFACES[surface];
    green += values.green;
    sealed += Math.round(values.sealed * 100);
    retention += Math.round(values.retention * 100);
    if (land.buffer) {
      bufferTotal++;
      if (surface === 'building' || surface === 'road' || surface === 'abutment') bufferOccupied++;
    }
    if (surface === 'abutment') bridgeRetentionLoss += Math.round((SURFACES[land.terrain].retention - values.retention) * 100);
  }

  function localQuality(footprint: readonly Cell[]) {
    const perCell = footprint.map((origin) => {
      let total = 0;
      let count = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const target = cell(origin.x + dx, origin.y + dy);
        if (Math.abs(dx) + Math.abs(dy) > 2 || !inside(target, size)) continue;
        const surface = surfaces.get(key(target));
        if (!surface) continue;
        total += SURFACES[surface].habitat;
        count++;
      }
      return count ? total / count : 0;
    });
    return perCell.reduce((total, value) => total + value, 0) / perCell.length;
  }

  const landCells = surfaces.size;
  return { landCells, greenRatio: green / landCells, sealedRatio: sealed / (100 * landCells),
    retention: retention / 100, retentionTarget: landCells, retentionRatio: Math.min(1, retention / (100 * landCells)),
    bufferTotal, bufferOccupied, bufferRatio: bufferTotal ? (bufferTotal - bufferOccupied) / bufferTotal : 1,
    bridgeRetentionLoss: bridgeRetentionLoss / 100, localQuality };
}
