import type { BuildingId } from '../content/buildings.ts';
import { geometry, type Facing } from '../domain/buildings/geometry.ts';
import { cell, key, type Cell } from '../domain/map/grid.ts';
import { buildNetwork } from '../domain/roads/network.ts';
import type { BridgeSite } from '../content/riverbanks.ts';

export const WIDTH = 20;
export const HEIGHT = 16;
export const bridge: BridgeSite = {
  id: 'visual-bridge', name: '滨河大道', bridgeName: '滨河大道桥', west: cell(8, 8), east: cell(13, 8),
  abutments: [cell(9, 8), cell(12, 8)], water: [cell(10, 8), cell(11, 8)],
  cells: [cell(9, 8), cell(10, 8), cell(11, 8), cell(12, 8)],
};

const row = (y: number, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => cell(a + i, y));
const col = (x: number, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => cell(x, a + i));
const streetCells = [
  ...row(4, 2, 8), ...row(8, 2, 8), ...row(12, 2, 8),
  ...col(3, 3, 13), ...col(7, 4, 12),
  ...row(4, 13, 18), ...row(8, 13, 19), ...row(12, 14, 18),
  ...col(14, 3, 13), ...col(17, 4, 13),
];
export const network = buildNetwork([...new Map(streetCells.map((c) => [key(c), c])).values()]
  .map((c) => ({ ...c, locked: true, paid: 0 })), [bridge]);

function lot(label: string, kind: Exclude<BuildingId,'home_midrise'>, x: number, y: number, facing: Facing, variant = 0) {
  const anchor = cell(x, y);
  return { label, kind, anchor, facing, variant, footprint: geometry(kind, anchor, facing) };
}

export const lots = [
  lot('独栋住宅', 'home_small', 4, 3, 0),
  lot('红砖联排住宅', 'home_row', 5, 3, 0),
  lot('现代庭院住宅', 'home_small', 4, 5, 2, 1),
  lot('独栋住宅', 'home_small', 6, 5, 2),
  lot('现代庭院住宅', 'home_small', 8, 5, 1, 1),
  lot('邻里商铺', 'shop_local', 4, 7, 0),
  lot('街角商铺', 'shop_local', 5, 7, 0, 1),
  lot('滨河商铺', 'shop_local', 8, 7, 0, 1),
  lot('现代庭院住宅', 'home_small', 6, 7, 0, 1),
  lot('红砖联排住宅', 'home_row', 4, 9, 2),
  lot('独栋住宅', 'home_small', 6, 9, 2),
  lot('红砖联排住宅', 'home_row', 4, 11, 0, 1),
  lot('街角商铺', 'shop_local', 8, 9, 2),
  lot('社区学校', 'school_local', 15, 5, 2),
  lot('社区公园', 'park_local', 16, 5, 2),
  lot('独栋住宅', 'home_small', 15, 7, 0),
  lot('现代庭院住宅', 'home_small', 16, 7, 0, 1),
  lot('红砖联排住宅', 'home_row', 15, 9, 2),
  lot('社区公园', 'park_local', 18, 9, 2),
  lot('现代庭院住宅', 'home_small', 16, 11, 0, 1),
  lot('红砖联排住宅', 'home_row', 15, 13, 2, 1),
  lot('独栋住宅', 'home_small', 18, 11, 0),
  lot('现代庭院住宅', 'home_small', 18, 7, 0, 1),
];
export const occupancy = new Map(lots.flatMap((building) => building.footprint.cells.map((c) => [key(c), building] as const)));

export const views = [
  { name: '街区鸟瞰', focus: cell(9, 7), zoom: 0 },
  { name: '住宅近景', focus: cell(5, 4), zoom: 1.84 },
  { name: '商业街', focus: cell(5, 7), zoom: 1.9 },
  { name: '学校与公园', focus: cell(16, 5), zoom: 1.94 },
  { name: '河岸与桥梁', focus: cell(11, 8), zoom: 1.72 },
  { name: '多建筑遮挡', focus: cell(6, 8), zoom: 1.93 },
] as const;

export function isWater({ x, y }: Cell) {
  const west = y < 3 ? 11 : y > 12 ? 9 : 10;
  return x >= west && x <= (y < 3 ? 12 : 11);
}
