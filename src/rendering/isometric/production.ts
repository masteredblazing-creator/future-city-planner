import { castShadows, streetDetails } from './street.ts';
import { landscape, canopy } from './landscape.ts';
import type { CityIndex } from '../../domain/city.ts';
import { buildingFootprint } from '../../domain/buildings/geometry.ts';
import { add, DIRECTIONS, key, landAt, STEPS, type Cell } from '../../domain/map/grid.ts';
import { drawBridge, fill, lamp, road } from '../../visual-d2/materials.ts';
import { SCENE_ART } from './assets.ts';
import { BRIDGE_ART, type MapArt } from './illustration.ts';
import { project } from './projection.ts';

type Canvas = CanvasRenderingContext2D;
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

export function productionMap(index: CityIndex, spatial = false): MapArt {
  return {
    includes: () => true,
    terrain(ctx, c, size) {
      const {x,y}=c;
      if (!x && !y) ctx.drawImage(landscape(size),-size*32,0);
      const building = index.occupancy.get(key(c));
      if (!building || building.kind === 'park_local') return;
      ground(ctx,x+.035,y+.035,.93,.93,building.kind.startsWith('home') ? '#98a66d' : '#b5ac96');
    },
    details(ctx) {
      {
        // Removable paving on the buffer's landward edge. Bridge approaches retain the full deck and road width.
        const large=index.world.size>=40;
        for (let y=0;y<(large?33:20);y++) for (const x of large?[17,20]:[8,11]) {
          if (index.network.has(key({x,y})) || !landAt({x,y},index.world.size).buffer) continue;
          const side=x<index.world.size/2 ? .23 : .53;
          const plaza=index.world.sites.some(site=>Math.abs(y-site.west.y)===1);
          ground(ctx,x+side-(plaza?.08:0),y,plaza?.40:.24,1,'#b8ad91');
          ground(ctx,x+side+.015,y,.02,1,'#d9c8a6');
        }
      }
      for (const building of new Set(index.occupancy.values())) {
        if (building.kind === 'park_local') continue;
        const footprint = buildingFootprint(building);
        if (index.network.get(key(footprint.access))?.kind !== 'road') continue;
        const {x,y} = footprint.entrance;
        const step = STEPS[footprint.direction];
        const width=building.kind==='shop_local' ? .88 : .30;
        // Connect the street-facing edge to the sidewalk, keeping the door clear.
        for (const lot of footprint.cells) {
          if (step.x ? lot.x!==x : lot.y!==y) continue;
          if (index.network.get(key(add(lot,step)))?.kind!=='road') continue;
          const along=(u:number,v:number)=>project(lot.x+.5+step.x*v+Math.abs(step.y)*u,
            lot.y+.5+step.y*v+Math.abs(step.x)*u);
          const strip=(l:number,r:number,a:number,b:number,tint:string)=>
            fill(ctx,[along(l,a),along(r,a),along(r,b),along(l,b)],tint);
          if(building.kind.startsWith('home')){
            for(const u of [-.45,.22]){
              strip(u,u+.23,.47,.56,'#385334');
              strip(u,u+.23,.46,.51,'#7b9e48');
            }
          } else {
            strip(-.5,.5,.34,.65,'#c4baa5');
            for(let j=0;j<5;j++)strip(j*.2-.5,j*.2-.49,.39,.61,'#776f6477');
          }
        }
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
    road(ctx,node) {
      road(ctx,node);
      streetDetails(ctx,node.cell.x,node.cell.y,node.mask);
    },
    shadows(ctx) { castShadows(ctx,index); },
  };
}

export function paintProductionBridge(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  ctx.translate(BRIDGE_ART.x,BRIDGE_ART.y);
  drawBridge(ctx,{ x:0,y:0 });
}

export function paintPlant(canvas: HTMLCanvasElement, kind: Plant) {
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2,2);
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
  canopy(ctx,size*1.29,seed);
}

export function vegetation(index: CityIndex) {
  const plants: { id: string; kind: Plant; at: Cell }[] = [];
  const entrances = new Set<string>();
  for (const building of new Set(index.occupancy.values())) {
    const geo = buildingFootprint(building);
    entrances.add(key(geo.entrance));
    entrances.add(key(geo.access));
  }
  for (let y=0;y<index.world.size;y++) for (let x=0;x<index.world.size;x++) {
    const c = { x,y }, id = key(c);
    if (entrances.has(id)) continue;
    const node = index.network.get(id);
    const seed = x*101+y*1459;
    if (node) {
      if (node.kind === 'road' && node.neighbors.size === 2 &&
          (node.mask === 5 || node.mask === 10) && (x+y*2)%4 === 0) {
        plants.push({ id, kind:'lamp', at: {x:x+(node.mask===5?.85:.66),y:y+(node.mask===5?.66:.85)} });
      }
      continue;
    }
    const land = landAt(c,index.world.size);
    if (land.reserve || index.occupancy.has(id) || land.terrain === 'water') continue;
    const adjacent = DIRECTIONS.some((direction) => {
      const neighbor = add(c,STEPS[direction]);
      return index.occupancy.has(key(neighbor)) || index.network.has(key(neighbor));
    });
    const pick = noise(seed+4);
    const woodland = Math.sin(x*.63+y*.22)+Math.cos(y*.46-x*.31)+Math.sin(x*.27-y*.59);
    const kind = land.buffer ? (pick>.58?'compact':pick>.21?'reeds':'shrub') :
      adjacent ? (pick>.77?'compact':pick>.55?'shrub':null) :
      pick+woodland*.17>1.03 ? 'broadleaf' : pick+woodland*.13>.88 ? 'compact' : pick>.925?'shrub':null;
    const west=landAt({x:x+1,y},index.world.size).terrain==='water';
    if(kind) plants.push({id,kind,at:{
      x:land.buffer?x+(west?.78:.22):x+.23+noise(seed+17)*.54,
      y:y+.18+noise(seed+29)*.64}});
    if (kind==='broadleaf' && pick>.64) plants.push({id:id+'-grove',kind:'compact',at:{x:x+.16,y:y+.78}});
  }
  return plants;
}
