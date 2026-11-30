import type { CityIndex } from '../../domain/city.ts';
import { buildingFootprint } from '../../domain/buildings/geometry.ts';
import { add, DIRECTIONS, key, landAt, STEPS, type Cell } from '../../domain/map/grid.ts';
import { drawBridge, fill, lamp, road, tree } from '../../visual-d2/materials.ts';
import { D3_REGION, SCENE_ART, inArtRegion } from './assets.ts';
import { BRIDGE_ART, type MapArt } from './illustration.ts';
import { project } from './projection.ts';

type Canvas = CanvasRenderingContext2D;
const grass = ['#a1ae75', '#a3b078', '#a5b279', '#a2af76'] as const;
const bank = ['#929e68', '#96a16a', '#99a46a', '#96a36b'] as const;
const water = ['#4d838a', '#4b8188', '#4e858b', '#4b8289'] as const;

export const BRIDGE_TEXTURE = SCENE_ART.bridge.id;
export const PLANTS = ['broadleaf', 'compact', 'shrub', 'reeds', 'lamp'] as const;
type Plant = (typeof PLANTS)[number];
export const PLANT_FRAME = SCENE_ART.plants;

function noise(seed: number) {
  const value = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  return ((Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0) % 10007) / 10007;
}

function ground(ctx: Canvas, x: number, y: number, width: number, height: number, tint: string) {
  fill(ctx, [project(x,y), project(x+width,y), project(x+width,y+height), project(x,y+height)], tint);
}

function ripples(ctx: Canvas, x: number, y: number, seed: number) {
  for (let i = 0; i < 7; i++) {
    const a = project(x+.24+.53*noise(seed+i*11), y+.24+.53*noise(seed+i*29));
    ctx.fillStyle = i % 3 ? '#b3dedb26' : '#c6ebe84f';
    ctx.fillRect(a.x-2, a.y, 2+6*noise(seed+i*71), i % 3 ? .55 : .85);
  }
}

export function productionMap(index: CityIndex, spatial = false): MapArt {
  return {
    includes: inArtRegion,
    terrain(ctx, c, size) {
      const { x,y } = c;
      const land = landAt(c, size);
      const seed = 37+x*131+y*1877;
      const variation = Math.floor(noise(seed)*4);
      if (land.terrain === 'water') {
        ground(ctx,x,y,1,1,water[variation]);
        for (const side of [-1,1]) {
          if (landAt({x:x+side,y},size).terrain === 'water') continue;
          const front = side < 0 ? x : x+.84;
          const shallows = side < 0 ? x+.16 : x+.72;
          ground(ctx,front,y,.16,1,'#b9a37b');
          ground(ctx,shallows,y,.12,1,'#77a397');
          ground(ctx,side < 0 ? x+.145 : x+.84,y,.015,1,'#c8b294');
        }
        ripples(ctx,x,y,seed);
        return;
      }
      ground(ctx,x,y,1,1,land.terrain === 'sand' ? '#c5ae7c' : (land.buffer ? bank : grass)[variation]);
      for (let i=0;i<23;i++) {
        const a = project(x+.06+.88*noise(seed+i*11),y+.06+.88*noise(seed+i*23));
        ctx.fillStyle = i % 4 ? '#e9dfa343' : '#4f693b4e';
        ctx.fillRect(a.x,a.y,.35+1.3*noise(seed+i*31),.45+noise(seed+i*7)*.5);
      }
      const building = index.occupancy.get(key(c));
      if (!building || building.kind === 'park_local') return;
      ground(ctx,x+.035,y+.035,.93,.93,building.kind.startsWith('home') ? '#98a66d' : '#b5ac96');
    },
    details(ctx) {
      if (spatial) {
        // Removable paving on the buffer's landward edge. Bridge approaches retain the full deck and road width.
        for (let y=D3_REGION.minY;y<=D3_REGION.maxY;y++) for (const x of [17,20]) {
          if (index.network.has(key({x,y})) || !landAt({x,y},index.world.size).buffer) continue;
          const side=x===17?.23:.53;
          const plaza=Math.abs(y-20)===1;
          ground(ctx,x+side-(plaza?.08:0),y,plaza?.40:.24,1,'#b8ad91');
          ground(ctx,x+side+.015,y,.02,1,'#d9c8a6');
        }
      }
      for (const building of new Set(index.occupancy.values())) {
        if (!inArtRegion(building.anchor) || building.kind === 'park_local') continue;
        const footprint = buildingFootprint(building);
        if (index.network.get(key(footprint.access))?.kind !== 'road') continue;
        const {x,y} = footprint.entrance;
        const step = STEPS[footprint.direction];
        const width=spatial && building.kind==='shop_local'?.70:.30;
        if (step.x) ground(ctx,x+(step.x>0?.80:-.15),y+.5-width/2,.35,width,'#c7b69a');
        else ground(ctx,x+.5-width/2,y+(step.y>0?.80:-.15),width,.35,'#c7b69a');
        if (!spatial || !building.expanded || building.kind!=='shop_local') continue;
        for (const c of footprint.cells) {
          const atEdge=step.x ? c.x===x : c.y===y;
          if (!atEdge) continue;
          if (step.x) ground(ctx,c.x+(step.x>0?.91:0),c.y,.09,1,'#d5c5a7');
          else ground(ctx,c.x,c.y+(step.y>0?.91:0),1,.09,'#d5c5a7');
        }
      }
    },
    road,
  };
}

export function paintProductionBridge(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  ctx.translate(BRIDGE_ART.x,BRIDGE_ART.y);
  drawBridge(ctx,{ x:0,y:0 });
}

export function paintPlant(canvas: HTMLCanvasElement, kind: Plant) {
  const ctx = canvas.getContext('2d')!;
  ctx.translate(PLANT_FRAME.anchor.x,PLANT_FRAME.anchor.y);
  if (kind === 'lamp') {
    lamp(ctx,0,0);
    return;
  }
  if (kind === 'reeds') {
    for (let i=0;i<9;i++) {
      const x = (i-4)*1.25;
      const tip = x*.55+(i%2 ? -2 : 1.6);
      fill(ctx,[{x,y:2},{x:x+1.15,y:1},{x:x+tip,y:-4-noise(i*171)*7}],
        i%2 ? '#748951' : '#9ba273');
    }
    return;
  }
  const props = { broadleaf: [19,7], compact: [13,21], shrub: [6,12] } as const;
  const [size, seed] = props[kind];
  tree(ctx,0,0,size,seed);
}

export function vegetation(index: CityIndex, spatial = false) {
  const plants: { id: string; kind: Plant; at: Cell }[] = [];
  const entrances = new Set<string>();
  for (const building of new Set(index.occupancy.values())) {
    const geo = buildingFootprint(building);
    entrances.add(key(geo.entrance));
    entrances.add(key(geo.access));
  }
  for (let y:number=D3_REGION.minY;y<=D3_REGION.maxY;y++) for (let x:number=D3_REGION.minX;x<=D3_REGION.maxX;x++) {
    const c = { x,y }, id = key(c);
    if (entrances.has(id)) continue;
    const node = index.network.get(id);
    const seed = x*101+y*1459;
    if (node) {
      if (node.kind === 'road' && node.neighbors.size === 2 &&
          (node.mask === 5 || node.mask === 10) && (x+y*2)%6 === 0) {
        plants.push({ id, kind:'lamp', at: {x:x+(node.mask===5?.85:.66),y:y+(node.mask===5?.66:.85)} });
      }
      continue;
    }
    const land = landAt(c,index.world.size);
    if (index.occupancy.has(id) || land.terrain === 'water') continue;
    const adjacent = DIRECTIONS.some((direction) => {
      const neighbor = add(c,STEPS[direction]);
      return index.occupancy.has(key(neighbor)) || index.network.has(key(neighbor));
    });
    const pick = noise(seed+4);
    const kind = land.buffer ? (pick > .75 ? 'compact' : pick > .47 ? 'reeds' : null) :
      adjacent ? (pick > .84 ? 'compact' : pick > .67 ? 'shrub' : null) :
      pick > .92 ? 'broadleaf' : pick > .82 ? 'shrub' : null;
    if (kind) plants.push({ id, kind, at:{x:spatial && land.buffer && kind!=='reeds' ? x+(x===17?.70:.28) :
      x+.28+noise(seed+17)*.40,y:y+.24+noise(seed+29)*.46} });
  }
  return plants;
}
