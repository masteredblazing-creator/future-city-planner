import type { Cell } from '../../domain/map/grid.ts';

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
export interface Point { x: number; y: number }

export function project(x: number, y: number): Point {
  return { x: (x - y) * (TILE_WIDTH / 2), y: (x + y) * (TILE_HEIGHT / 2) };
}

export function gridPoint(world: Point): Point {
  return {
    x: world.x / TILE_WIDTH + world.y / TILE_HEIGHT,
    y: world.y / TILE_HEIGHT - world.x / TILE_WIDTH,
  };
}

export function pickCell(world: Point): Cell {
  const { x, y } = gridPoint(world);
  return { x: Math.floor(x), y: Math.floor(y) };
}

export function tileCenter({ x, y }: Cell): Point {
  return project(x + 0.5, y + 0.5);
}

export function tileCorners({ x, y }: Cell): Point[] {
  return [project(x, y), project(x + 1, y), project(x + 1, y + 1), project(x, y + 1)];
}
