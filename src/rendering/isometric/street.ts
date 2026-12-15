import type { CityIndex } from '../../domain/city.ts';
import { buildingFootprint } from '../../domain/buildings/geometry.ts';
import { project } from './projection.ts';
import { fill } from '../../visual-d2/materials.ts';

type Canvas = CanvasRenderingContext2D;

export function castShadows(ctx:Canvas, index:CityIndex) {
  ctx.save();
  ctx.beginPath();
  const n=index.world.size;
  for(const p of [project(0,0),project(n,0),project(n,n),project(0,n)])ctx.lineTo(p.x,p.y);
  ctx.closePath();
  ctx.clip();
  for(const building of new Set(index.occupancy.values())){
    if(building.kind==='park_local')continue;
    const {width,height,anchor:{x,y}}=buildingFootprint(building);
    const h=building.kind==='home_midrise'?72:building.kind==='home_row'?38:building.kind==='shop_local'?20:30;
    const inset=building.expanded?.28:.14;
    const a=project(x+inset,y+inset), b=project(x+width-inset,y+inset);
    const c=project(x+width-inset,y+height-inset),d=project(x+inset,y+height-inset);
    for(const [length,tint] of [[.81,'#132e4133'],[.7,'#12254122'],[.18,'#11223743']] as const){
      const shift=(p:typeof a)=>({x:p.x+h*length,y:p.y+h*length*.4});
      fill(ctx,[a,b,shift(b),shift(c),shift(d),d],tint);
    }
  }
  ctx.restore();
}

// Edge markings only. The traffic layer owns the vehicles.
export function streetDetails(ctx:Canvas,x:number,y:number,mask:number){
  if(mask!==5 && mask!==10)return;
  const vertical=mask===5;
  const p=(u:number,v:number,h=0)=>{
    const pt=project(x+(vertical?v:u),y+(vertical?u:v));
    return {x:pt.x,y:pt.y-h};
  };
  for(const v of [.24,.76]){
    fill(ctx,[p(0,v),p(1,v),p(1,v+.014),p(0,v+.014)],'#f6f4e7b0');
    fill(ctx,[p(0,v-.024),p(1,v-.024),p(1,v),p(0,v)],'#23334050');
  }
}
