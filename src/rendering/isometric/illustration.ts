import type { CityIndex } from '../../domain/city.ts';
import { cell, DIRECTIONS, key, landAt, SIZE, type Cell } from '../../domain/map/grid.ts';
import type { RoadNode } from '../../domain/roads/network.ts';
import { project, tileCorners, type Point } from './projection.ts';

type Canvas = CanvasRenderingContext2D;
export const MAP_ORIGIN = { x: 654, y: 20 };
export const ART_ORIGIN = { x: 94, y: 102 };
export const BRIDGE_ART = { width: 180, height: 114, x: 40, y: 22 };

function polygon(ctx: Canvas, vertices: Point[], color: string, outline?: string) {
  const [first, ...rest] = vertices;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (const p of rest) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function prism(ctx: Canvas, x: number, y: number, w: number, d: number, z: number, colors: readonly string[], base = 0) {
  const corners = [project(x, y), project(x + w, y), project(x + w, y + d), project(x, y + d)];
  const top = corners.map((p) => ({ x: p.x, y: p.y - z - base }));
  const bottom = corners.map((p) => ({ x: p.x, y: p.y - base }));
  polygon(ctx, [top[1], top[2], bottom[2], bottom[1]], colors[1]);
  polygon(ctx, [top[2], top[3], bottom[3], bottom[2]], colors[2]);
  polygon(ctx, top, colors[0]);
}

function quad(ctx: Canvas, x: number, y: number, w: number, d: number, color: string) {
  polygon(ctx, [project(x, y), project(x + w, y), project(x + w, y + d), project(x, y + d)], color);
}

function stroke(ctx: Canvas, from: Point, to: Point, color: string, width = 1) {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function noise(x: number, y: number) {
  return ((x * 73856093 ^ y * 19349663) >>> 0) % 97;
}

function drawRoad(ctx: Canvas, node: Extract<RoadNode, { kind: 'road' }>) {
  const { x, y } = node.road;
  const sidewalk = '#c9c7b4';
  const asphalt = '#6c777a';
  const arm = 0.29;
  quad(ctx, x + 0.12, y + 0.12, 0.76, 0.76, sidewalk);
  quad(ctx, x + 0.23, y + 0.23, 0.54, 0.54, asphalt);
  const strips = [
    [x + 0.12, y, 0.76, 0.52, x + 0.23, y, 0.54, 0.5],
    [x + 0.48, y + 0.12, 0.52, 0.76, x + 0.5, y + 0.23, 0.5, 0.54],
    [x + 0.12, y + 0.48, 0.76, 0.52, x + 0.23, y + 0.5, 0.54, 0.5],
    [x, y + 0.12, 0.52, 0.76, x, y + 0.23, 0.5, 0.54],
  ];
  const marking = [
    [project(x + 0.5, y + 0.07), project(x + 0.5, y + arm)],
    [project(x + 0.93, y + 0.5), project(x + 1 - arm, y + 0.5)],
    [project(x + 0.5, y + 0.93), project(x + 0.5, y + 1 - arm)],
    [project(x + 0.07, y + 0.5), project(x + arm, y + 0.5)],
  ];
  DIRECTIONS.forEach((direction, i) => {
    if (!node.neighbors.has(direction)) return;
    const [sx, sy, sw, sh] = strips[i];
    quad(ctx, sx, sy, sw, sh, sidewalk);
  });
  DIRECTIONS.forEach((direction, i) => {
    if (!node.neighbors.has(direction)) return;
    const [, , , , ax, ay, aw, ah] = strips[i];
    quad(ctx, ax, ay, aw, ah, asphalt);
  });
  quad(ctx, x + 0.23, y + 0.23, 0.54, 0.54, asphalt);
  DIRECTIONS.forEach((direction, i) => {
    if (node.neighbors.has(direction)) stroke(ctx, marking[i][0], marking[i][1], '#ded9bc', 1.2);
  });
  if (node.neighbors.size >= 3) {
    DIRECTIONS.forEach((direction, i) => {
      if (!node.neighbors.has(direction)) return;
      for (const offset of [0.28, 0.40, 0.52, 0.64]) {
        if (i % 2) quad(ctx, x + (i === 1 ? .84 : .08), y + offset, .07, .055, '#dedbca');
        else quad(ctx, x + offset, y + (i === 2 ? .84 : .08), .055, .07, '#dedbca');
      }
    });
  } else if (node.neighbors.size === 2 && noise(x, y) % 4 === 0) {
    const p = project(x + .84, y + .84);
    stroke(ctx, p, { x: p.x + 7, y: p.y + 2 }, '#394c474a', 2);
    stroke(ctx, p, { x: p.x, y: p.y - 12 }, '#536966', 1.7);
    stroke(ctx, { x: p.x, y: p.y - 12 }, { x: p.x + 4, y: p.y - 12 }, '#e8dfba', 2);
  }
}

export interface MapArt {
  includes: (c: Cell) => boolean;
  terrain: (ctx: Canvas, c: Cell, size: number) => void;
  shadows?: (ctx: Canvas) => void;
  details: (ctx: Canvas) => void;
  road: (ctx: Canvas, node: Extract<RoadNode, { kind: 'road' }>) => void;
}

export function paintMap(canvas: HTMLCanvasElement, index: CityIndex, size: number = SIZE, art?: MapArt) {
  const { network } = index;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, MAP_ORIGIN.y);
  // Draw a single board under the tile fills so fractional camera zoom never shows gaps.
  prism(ctx, 0, 0, size, size, 10, ['#9ba887', '#768973', '#829679'], -10);
  quad(ctx, 0, 0, size, size, '#adbd9b');
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = cell(x, y);
      if (art?.includes(c)) {
        art.terrain(ctx, c, size);
        continue;
      }
      const land = landAt(c, size);
      const variant = noise(x, y) % 4;
      if (land.terrain === 'water') {
        quad(ctx, x, y, 1, 1, ['#47808a', '#508890', '#508b92', '#4b838b'][variant]);
        if (landAt(cell(x - 1, y), size).terrain !== 'water') {
          quad(ctx, x, y, 0.14, 1, '#ac976b');
          quad(ctx, x + 0.14, y, 0.10, 1, '#739f95');
        }
        if (landAt(cell(x + 1, y), size).terrain !== 'water') {
          quad(ctx, x + 0.86, y, 0.14, 1, '#bda77a');
          quad(ctx, x + 0.76, y, 0.10, 1, '#79a99c');
        }
        const p = project(x + 0.3, y + 0.53);
        stroke(ctx, p, { x: p.x + 9 + variant * 2, y: p.y }, '#a4d6d34e');
        if (variant === 1) stroke(ctx, { x: p.x - 13, y: p.y + 5 }, { x: p.x - 4, y: p.y + 5 }, '#89c9ca51');
        continue;
      }
      const colors = land.buffer ? ['#93a86d', '#92a870', '#99ad76', '#9bb17a']
        : ['#a4b478', '#a8b87c', '#a9b982', '#adb984'];
      polygon(ctx, tileCorners(cell(x, y)), land.terrain === 'sand' ? '#c5ae7c' : colors[variant], '#8a9c6752');
      const p = project(x + 0.35, y + 0.5);
      for (let i = 0; i < 12; i++) {
        const px = 0.07 + noise(x * 19 + i, y * 11 - i) / 114;
        const py = 0.07 + noise(y * 23 + i, x * 7 + i * 3) / 114;
        const speck = project(x + px, y + py);
        ctx.fillStyle = i % 3 === 0 ? '#44563231' : '#e6e0b833';
        ctx.fillRect(speck.x, speck.y, 1 + (i % 2), 1);
      }
      if ((noise(x, y) < 38 || land.buffer) && !network.has(key(cell(x, y)))) {
        stroke(ctx, p, { x: p.x - 3, y: p.y - 3 }, land.buffer ? '#789a74' : '#a0b28e');
        stroke(ctx, p, { x: p.x + 2, y: p.y - 4 }, land.buffer ? '#789a74' : '#a0b28e');
        if (land.buffer) {
          const shoot = project(x + 0.7, y + 0.59);
          stroke(ctx, shoot, { x: shoot.x + 2, y: shoot.y - 6 }, '#82a17d');
        }
      }
    }
  }
  art?.details(ctx);
  network.forEach((node) => {
    if (node.kind !== 'road') return;
    if (art?.includes(node.cell)) art.road(ctx, node);
    else drawRoad(ctx, node);
  });
  art?.shadows?.(ctx);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = cell(x, y);
    const id = key(c);
    if (art?.includes(c) || index.occupancy.has(id) || network.has(id) || landAt(c, size).terrain === 'water') continue;
    const variation = noise(x, y);
    const grove = size === 40 && ((x < 7 && y > 24) || (x >= 24 && x < 30 && y > 32));
    const bankTree = landAt(c, size).buffer && variation < 32;
    if ((grove && variation < 57) || bankTree) landscapeTree(ctx, x + 0.54, y + 0.51, 10 + variation % 10, variation);
  }
  ctx.restore();
}

function landscapeTree(ctx: Canvas, x: number, y: number, height: number, variation: number) {
  const p = project(x, y);
  ctx.beginPath();
  ctx.ellipse(p.x + 8, p.y + 2, 12, 4, -.22, 0, Math.PI * 2);
  ctx.fillStyle = '#344e3b4f';
  ctx.fill();
  stroke(ctx, p, { x: p.x, y: p.y - height }, '#6e5e43', 2);
  for (const [dx, dy] of [[-5, 1], [2, 3], [5, -3], [-2, -6]]) {
    const cx = p.x + dx, cy = p.y - height + dy;
    const shade = ctx.createRadialGradient(cx - 2, cy - 3, 1, cx, cy, 7);
    shade.addColorStop(0, variation % 2 ? '#acb977' : '#8fa86a');
    shade.addColorStop(1, '#526f40');
    ctx.beginPath();
    ctx.ellipse(cx, cy, 6.6, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();
  }
}

function bridgeHeight(x: number) {
  return 8 * Math.min(x, 1, 4 - x);
}

function deckPoint(x: number, y: number, height = 0) {
  const p = project(x, y);
  return { x: p.x, y: p.y - bridgeHeight(x) - height };
}

export function bridgeDeckTile(offset: number): Point[] {
  return [deckPoint(offset, 0.12), deckPoint(offset + 1, 0.12),
    deckPoint(offset + 1, 0.88), deckPoint(offset, 0.88)];
}

export function paintBridge(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  ctx.translate(BRIDGE_ART.x, BRIDGE_ART.y);
  const deck = (x: number, end: number, north: number, south: number) =>
    [deckPoint(x, north), deckPoint(end, north), deckPoint(end, south), deckPoint(x, south)];

  quad(ctx, 0.18, 0.14, 3.82, 0.8, '#3e575741');
  for (const x of [0.84, 2.96]) {
    prism(ctx, x, 0.19, 0.2, 0.62, 6, ['#d6d5c7', '#959e99', '#a8ada1']);
  }
  for (let x = 0; x < 4; x++) {
    const [, , southEnd, southStart] = bridgeDeckTile(x);
    const underside = (p: Point) => ({ x: p.x, y: p.y + 3 });
    polygon(ctx, [southStart, southEnd, underside(southEnd), underside(southStart)], '#606c69');
    polygon(ctx, bridgeDeckTile(x), '#c9cec3');
    polygon(ctx, deck(x, x + 1, 0.23, 0.77), '#858e8a');
    stroke(ctx, deckPoint(x + 0.13, 0.5), deckPoint(x + 0.8, 0.5), '#eee5bc', 1.2);
    if (x > 0) stroke(ctx, deckPoint(x, 0.23), deckPoint(x, 0.77), '#717d78', 0.8);
  }
  for (const side of [0.15, 0.85]) {
    for (const x of [0.25, 1, 1.5, 2, 2.5, 3, 3.75]) {
      stroke(ctx, deckPoint(x, side), deckPoint(x, side, 5), '#5f7973', 1.5);
    }
    let from = 0.25;
    for (const to of [1, 3, 3.75]) {
      stroke(ctx, deckPoint(from, side, 5), deckPoint(to, side, 5), '#e9ede0', 2.1);
      from = to;
    }
  }
}
