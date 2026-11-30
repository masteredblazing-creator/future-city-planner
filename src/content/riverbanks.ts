import { cell, key, type Cell } from '../domain/map/grid.ts';
import type { Building, Facing } from '../domain/buildings/geometry.ts';
import type { Road } from '../domain/roads/network.ts';
import type { BuildingId } from './buildings.ts';

export const SCENARIO = {
  id: 'two-riverbank-communities',
  name: '一条河，两座社区',
  budget: 100,
  day: 0,
} as const;

export const BRIDGE_SITES = ([
  { id: 'bridge_north', name: '北桥位', bridgeName: '北桥', west: cell(7, 8), east: cell(12, 8) },
  { id: 'bridge_south', name: '南桥位', bridgeName: '南桥', west: cell(7, 11), east: cell(12, 11) },
] as const).map((site) => {
  const y = site.west.y;
  const abutments = [cell(8, y), cell(11, y)] as const;
  const water = [cell(9, y), cell(10, y)] as const;
  return { ...site, abutments, water, cells: [abutments[0], ...water, abutments[1]] as const };
});

export type BridgeSite = Omit<(typeof BRIDGE_SITES)[number], 'id' | 'name' | 'bridgeName'> & {
  id: string; name: string; bridgeName: string;
};

export function bridgeCost(site: BridgeSite) {
  return 18 + 6 * site.water.length + 2 * site.abutments.length;
}

export function bridgeSiteAt(target: Cell, sites: readonly BridgeSite[] = BRIDGE_SITES) {
  return sites.find(({ cells }) => cells.some((c) => c.x === target.x && c.y === target.y));
}

function seeded(id: string, kind: BuildingId, anchor: Cell, facing: Facing, residents = 0): Building {
  return { id, kind, anchor, facing, residents, locked: true, paid: 0 };
}

export const SEED_BUILDINGS = [
  seeded('west-school', 'school_local', cell(4, 10), 2),
  seeded('west-home-1', 'home_small', cell(4, 8), 0, 10),
  seeded('west-home-2', 'home_small', cell(5, 8), 0, 10),
  seeded('west-shop-1', 'shop_local', cell(6, 8), 0),
  seeded('west-shop-2', 'shop_local', cell(6, 10), 2),
] as const;

const initialRoads = [
  ...Array.from({ length: 4 }, (_, i) => cell(i + 4, 9)),
  ...Array.from({ length: 6 }, (_, i) => cell(7, 7 + i)),
  ...Array.from({ length: 6 }, (_, i) => cell(12, 7 + i)),
  cell(13, 9),
];
export const SEED_ROADS: readonly Road[] = [...new Map(initialRoads.map((c) => [key(c), c])).values()]
  .map((c) => ({ ...c, locked: true, paid: 0 }));
