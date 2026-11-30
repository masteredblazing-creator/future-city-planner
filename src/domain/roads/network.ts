import { add, DIRECTIONS, key, STEPS, type Cell, type Direction } from '../map/grid.ts';
import type { BridgeSite } from '../../content/riverbanks.ts';

export const ROAD_COST = 2;
export const ROAD_CAPACITY = 40;
export const BRIDGE_CAPACITY = 24;

export interface Road extends Cell {
  readonly paid: number;
  readonly locked: boolean;
}

interface BridgeSegment {
  readonly kind: 'bridge';
  readonly cell: Cell;
  readonly site: BridgeSite;
}

type Segment = BridgeSegment | { readonly kind: 'road'; readonly cell: Road; readonly road: Road };
export type RoadNode = Segment & {
  readonly neighbors: ReadonlyMap<Direction, string>;
  readonly mask: number;
};

function bridgeAllows(segment: Segment, other: Segment, direction: Direction) {
  if (segment.kind === 'road') return true;
  if (direction !== 'east' && direction !== 'west') return false;
  if (other.kind === 'bridge') return segment.site.id === other.site.id;
  return key(other.cell) === key(direction === 'east' ? segment.site.east : segment.site.west);
}

export function buildNetwork(roads: readonly Road[], sites: readonly BridgeSite[] = []): ReadonlyMap<string, RoadNode> {
  const segments = new Map<string, Segment>();
  for (const road of roads) segments.set(key(road), { kind: 'road', cell: road, road });
  for (const site of sites) {
    for (const cell of site.cells) segments.set(key(cell), { kind: 'bridge', cell, site });
  }
  return new Map(Array.from(segments, ([id, segment]) => {
    const neighbors = new Map<Direction, string>();
    let mask = 0;
    DIRECTIONS.forEach((direction, side) => {
      const neighbor = key(add(segment.cell, STEPS[direction]));
      const other = segments.get(neighbor);
      const reverse = DIRECTIONS[(side + 2) % DIRECTIONS.length];
      if (other && bridgeAllows(segment, other, direction) && bridgeAllows(other, segment, reverse)) {
        neighbors.set(direction, neighbor);
        mask |= 1 << side;
      }
    });
    return [id, { ...segment, neighbors, mask }];
  }));
}

export function roadEdgeId(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function roadPaths(network: ReadonlyMap<string, RoadNode>, startId: string, closedEdge?: string) {
  const parents = new Map<string, string | null>();
  if (!network.has(startId)) return parents;
  parents.set(startId, null);
  const queue = [startId];
  for (const id of queue) {
    for (const neighbor of network.get(id)!.neighbors.values()) {
      if (parents.has(neighbor) || (closedEdge && roadEdgeId(id, neighbor) === closedEdge)) continue;
      parents.set(neighbor, id);
      queue.push(neighbor);
    }
  }
  return parents;
}

export function roadPath(parents: ReadonlyMap<string, string | null>, end: string) {
  if (!parents.has(end)) return null;
  const path: string[] = [];
  for (let id: string | null = end; id !== null; id = parents.get(id)!) path.push(id);
  return path.reverse();
}

export function roadDistance(network: ReadonlyMap<string, RoadNode>, start: Cell, end: Cell): number | null {
  const path = roadPath(roadPaths(network, key(start)), key(end));
  return path ? path.length - 1 : null;
}

export function roadShape(mask: number) {
  const degree = DIRECTIONS.filter((_, i) => mask & (1 << i)).length;
  if (degree === 0) return '孤立道路';
  if (degree === 1) return '道路端头';
  if (degree === 2) return mask === 5 || mask === 10 ? '直线道路' : '弯道路口';
  return degree === 3 ? 'T 字路口' : '十字路口';
}

export function roadStroke(start: Cell, end: Cell, axis: 'x' | 'y'): Cell[] {
  const first = start[axis];
  const last = end[axis];
  const step = first <= last ? 1 : -1;
  return Array.from({ length: Math.abs(last - first) + 1 }, (_, n) => ({
    ...start, [axis]: first + n * step,
  }));
}
