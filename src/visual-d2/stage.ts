import { BUILDING_IDS } from '../content/buildings.ts';
import { key, type Cell } from '../domain/map/grid.ts';
import architecture from './architecture-d2.webp?inline';
import { ART_ORIGIN } from '../rendering/isometric/illustration.ts';
import { pickCell, project, type Point } from '../rendering/isometric/projection.ts';
import { bridge, HEIGHT, isWater, lots, network, occupancy, WIDTH } from './district.ts';
import { drawBridge, drawTerrain, streetObjects } from './materials.ts';

export const bounds = { left: -HEIGHT * 32 - 20, right: WIDTH * 32 + 20, top: -36, bottom: (WIDTH + HEIGHT) * 16 + 24 };
const frameWidth = 188;
const frameHeight = 184;
const atlasScale = 2;
type Lot = (typeof lots)[number];

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export async function makeStage() {
  const art = new Image();
  art.src = architecture;
  await art.decode();
  const mask = surface(art.width, art.height).getContext('2d')!;
  mask.drawImage(art, 0, 0);
  const sprites = lots.map((lot) => {
    const position = project(lot.anchor.x, lot.anchor.y);
    const foot = project(lot.anchor.x + lot.footprint.width, lot.anchor.y + lot.footprint.height);
    return {
      lot, depth: foot.y + foot.x * 0.0001,
      x: position.x - ART_ORIGIN.x, y: position.y - ART_ORIGIN.y,
      sx: lot.facing * frameWidth * atlasScale,
      sy: (BUILDING_IDS.indexOf(lot.kind) * 2 + lot.variant) * frameHeight * atlasScale,
    };
  }).sort((a, b) => a.depth - b.depth);
  const picking = new Map<number, Uint8ClampedArray>();
  for (const sprite of sprites) {
    const index = sprite.sy * art.width + sprite.sx;
    if (picking.has(index)) continue;
    const data = mask.getImageData(sprite.sx, sprite.sy, frameWidth * atlasScale, frameHeight * atlasScale).data;
    const alpha = new Uint8ClampedArray(data.length / 4);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[4 * i + 3];
    picking.set(index, alpha);
  }
  const foot = project(bridge.east.x, bridge.east.y + 1);
  const objects = [
    ...streetObjects(),
    ...sprites.map((sprite) => ({ depth: sprite.depth, draw: (ctx: CanvasRenderingContext2D) => {
      ctx.drawImage(art, sprite.sx, sprite.sy, frameWidth * atlasScale, frameHeight * atlasScale, sprite.x, sprite.y, frameWidth, frameHeight);
    } })),
    { depth: foot.y + foot.x * 0.0001, draw: drawBridge },
  ].sort((a, b) => a.depth - b.depth);
  const resolution = 2;
  const image = surface((bounds.right - bounds.left) * resolution, (bounds.bottom - bounds.top) * resolution);
  const ctx = image.getContext('2d')!;
  ctx.scale(resolution, resolution);
  ctx.translate(-bounds.left, -bounds.top);
  drawTerrain(ctx);
  for (const object of objects) object.draw(ctx);
  return {
    image,
    select(point: Point): { lot?: Lot; cell: Cell; label: string } | undefined {
      for (let i = sprites.length - 1; i >= 0; i--) {
        const sprite = sprites[i];
        const x = Math.floor((point.x - sprite.x) * atlasScale), y = Math.floor((point.y - sprite.y) * atlasScale);
        if (x < 0 || y < 0 || x >= frameWidth * atlasScale || y >= frameHeight * atlasScale) continue;
        const alpha = picking.get(sprite.sy * art.width + sprite.sx)!;
        if (alpha[y * frameWidth * atlasScale + x] > 220) {
          return { lot: sprite.lot, cell: sprite.lot.anchor, label: sprite.lot.label };
        }
      }
      const c = pickCell(point);
      if (c.x < 0 || c.x >= WIDTH || c.y < 0 || c.y >= HEIGHT) return undefined;
      const lot = occupancy.get(key(c));
      const route = network.get(key(c));
      return { lot, cell: c, label: lot?.label ?? (route?.kind === 'bridge' ? bridge.bridgeName : route ? '街道' : isWater(c) ? '河道' : '绿地') };
    },
  };
}
