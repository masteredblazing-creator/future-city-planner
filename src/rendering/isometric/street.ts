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

// Small parked vehicles provide scale. Only straight two-arm sections receive them.
export function streetDetails(ctx:Canvas,x:number,y:number,mask:number){
  if(mask!==5 && mask!==10)return;
  const seed=x*71+y*139;
  const vertical=mask===5;
  const p=(u:number,v:number,h=0)=>{
    const pt=project(x+(vertical?v:u),y+(vertical?u:v));
    return {x:pt.x,y:pt.y-h};
  };
  for(const v of [.24,.76]){
    fill(ctx,[p(0,v),p(1,v),p(1,v+.014),p(0,v+.014)],'#f6f4e7b0');
    fill(ctx,[p(0,v-.024),p(1,v-.024),p(1,v),p(0,v)],'#23334050');
  }
  if(seed%5>1)return;
  const v=seed%2?.36:.64;
  const color=['#e9ebed','#c14e37','#396f96','#f1b349','#c6ced0'][seed%7%5];
  const slab=(u:number,end:number,w:number,h:number,tint:string)=>
    fill(ctx,[p(u,v-w,h),p(end,v-w,h),p(end,v+w,h),p(u,v+w,h)],tint);
  slab(.33,.79,.118,0,'#14253396');
  slab(.32,.69,.086,1,'#13212b');
  slab(.33,.68,.083,2.6,color);
  slab(.39,.64,.078,3.6,'#233748');
  slab(.43,.59,.068,4.7,color);
  slab(.45,.56,.05,5,'#ffffff45');
}
