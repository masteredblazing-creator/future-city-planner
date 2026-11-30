import { BUILDINGS, LAND_USE, type BuildingId } from '../../content/buildings.ts';
import { add, cell, STEPS, type Cell, type Direction } from '../map/grid.ts';

export const FACINGS = ['south', 'west', 'north', 'east'] as const;
export type Facing = 0 | 1 | 2 | 3;

export interface Building {
  readonly id: string;
  readonly kind: BuildingId;
  readonly anchor: Cell;
  readonly facing: Facing;
  readonly paid: number;
  readonly locked: boolean;
  readonly residents: number;
  readonly expanded?: true;
}

export function nextFacing(facing: Facing): Facing {
  return ((facing + 1) % 4) as Facing;
}

const expandedLots = {
  shop_local: { width: 2, height: 2, entranceX: 0 },
  school_local: { width: 4, height: 4, entranceX: 1 },
  park_local: { width: 3, height: 3, entranceX: 1 },
};
export function hasExpandedLot(kind: BuildingId) { return Object.hasOwn(expandedLots, kind); }

export function geometry(kind: BuildingId, anchor: Cell, facing: Facing, expanded?: true) {
  const definition = expanded && hasExpandedLot(kind) ? expandedLots[kind as keyof typeof expandedLots] : BUILDINGS[kind];
  let width: number = definition.width;
  let height: number = definition.height;
  let entranceOffset = cell('entranceX' in definition ? definition.entranceX : kind === 'home_midrise' ? 1 : 0, definition.height - 1);
  for (let n = 0; n < facing; n++) {
    entranceOffset = cell(height - 1 - entranceOffset.y, entranceOffset.x);
    [width, height] = [height, width];
  }
  const direction: Direction = FACINGS[facing];
  const entrance = add(anchor, entranceOffset);
  const cells = Array.from({ length: width * height }, (_, n) =>
    add(anchor, cell(n % width, Math.floor(n / width))),
  );
  return { width, height, cells, entrance, direction, access: add(entrance, STEPS[direction]), anchor, facing, landUse: LAND_USE[kind] };
}

export function buildingFootprint(building: Building) {
  return { buildingId:building.id, ...geometry(building.kind, building.anchor, building.facing, building.expanded) };
}
