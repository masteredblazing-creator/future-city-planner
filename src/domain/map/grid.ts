import { expedition, FIELD_SIZE, protectedZone } from '../../content/expedition.ts';

export interface Cell {
  readonly x: number;
  readonly y: number;
}

export type Terrain = 'grass' | 'sand' | 'water';
export type Direction = 'north' | 'east' | 'south' | 'west';
export const SIZE = 20;
export const FREE_SIZE = 40;
export const DIRECTIONS = ['north', 'east', 'south', 'west'] as const;
export const STEPS: Record<Direction, Cell> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

export function cell(x: number, y: number): Cell {
  return { x, y };
}

export function key({ x, y }: Cell): string {
  return `${x},${y}`;
}

export function add(a: Cell, b: Cell): Cell {
  return cell(a.x + b.x, a.y + b.y);
}

export function inside({ x, y }: Cell, size: number = SIZE): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < size && y < size;
}

export function landAt({ x, y }: Cell, size: number = SIZE): { terrain: Terrain; buffer: boolean; reserve?: string } {
  if (size >= FREE_SIZE) {
    const edge = y >= 38 ? 23 : y >= 35 ? 21 : y >= 33 ? 20 : 19;
    if (x >= 18 && x <= edge) return { terrain: 'water', buffer: false };
    const buffer = x === 17 || x === edge + 1;
    if (!buffer && size === FIELD_SIZE && expedition && protectedZone(x,y,expedition))
      return { terrain:'grass', buffer:false, reserve:expedition.reserve };
    return { terrain: buffer && y >= 26 ? 'sand' : 'grass', buffer };
  }
  if (x === 9 || x === 10) return { terrain: 'water', buffer: false };
  const buffer = x === 8 || x === 11;
  return { terrain: buffer && y === 11 ? 'sand' : 'grass', buffer };
}
