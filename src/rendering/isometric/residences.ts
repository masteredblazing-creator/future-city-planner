import type { BuildingId } from '../../content/buildings.ts';
import { geometry, type Facing } from '../../domain/buildings/geometry.ts';
import type { Cell } from '../../domain/map/grid.ts';
import { project } from './projection.ts';

type XYZ = [number, number, number];
type Palette = [string, string, string];

// Reuse the gabled cottages and pitched brick terraces alongside newer infill.
export function residence(kind: BuildingId, anchor: Cell) {
  const hash = anchor.x + anchor.y;
  if (kind === 'home_midrise') return 'tower';
  if (kind === 'home_small' && (hash & 1)) return 'villa';
  if (kind === 'home_row' && (hash & 1)) return 'terrace';
  return null;
}

export const housePivot = {x:90, y:106};
export function renderHome(kind: BuildingId, facing: Facing, style: 'tower'|'villa'|'terrace', warm: boolean) {
  const {width:w,height:d,entrance} = geometry(kind,{x:0,y:0},facing);
  const sheet = document.createElement('canvas');
  sheet.width = 540;
  sheet.height = 540;
  const ctx = sheet.getContext('2d')!;
  ctx.scale(3,3);
  ctx.translate(housePivot.x,housePivot.y);
  ctx.lineJoin = 'round';
  function path(vertices:XYZ[]) {
    ctx.beginPath();
    vertices.forEach(([x,y,z],i)=>{
      const p = project(x,y);
      if(i) ctx.lineTo(p.x,p.y-z);
      else ctx.moveTo(p.x,p.y-z);
    });
  }
  function face(points:XYZ[], tone:string) {
    path(points);
    ctx.closePath();
    ctx.fillStyle=tone;
    ctx.fill();
    ctx.lineWidth=.16;
    ctx.strokeStyle=tone;
    ctx.stroke();
  }
  function line(a:XYZ,b:XYZ,tone:string,weight=.45){
    path([a,b]);ctx.strokeStyle=tone;ctx.lineWidth=weight;ctx.stroke();
  }
  function box(x:number,y:number,u:number,v:number,z:number,h:number,[top,left,right]:Palette) {
    const X=x+u,Y=y+v,H=z+h;
    face([[x,Y,z],[X,Y,z],[X,Y,H],[x,Y,H]],left);
    face([[X,y,z],[X,Y,z],[X,Y,H],[X,y,H]],right);
    face([[x,y,H],[X,y,H],[X,Y,H],[x,Y,H]],top);
  }
  const white:Palette=warm?['#f8ecd7','#e5d1b7','#92897f']:['#eef1ec','#d7dcdc','#85939d'];
  const graphite:Palette=['#78868a','#454f56','#263445'];
  const timber:Palette=['#edbf88','#b96b43','#754537'];
  const garden:Palette=['#92b54f','#577e41','#31523d'];
  const tower=style==='tower',villa=style==='villa';
  const floors=tower?6:villa?2:3;
  const pitch=tower?12:11.5;
  const a=w===2?.13:.11,b=d===2?.13:.11;
  const X=w-a,Y=d-b;
  const roof=floors*pitch+1;
  box(.02,.02,w-.04,d-.04,0,.55,['#afb195','#8c9475','#687660']);
  box(a-.025,b-.025,X-a+.05,Y-b+.05,.55,1,graphite);
  for(let i=0;i<floors;i++){
    const z=1+i*pitch;
    const dx=villa&&i===1?.14:0;
    const dy=villa&&i===1?.09:0;
    const wall=i===0?graphite:(!villa&&i===1&&warm)?timber:white;
    box(a,b,X-a-dx,Y-b-dy,z,pitch,wall);
    // Both visible elevations use the same bay spacing and a shaded glass reveal.
    for(const east of [false,true]){
      const start=east?b:a,end=east?Y-dy:X-dx;
      const span=end-start;
      const count=span>1?6:3;
      const bay=span/count;
      const side=east?X-dx:Y-dy;
      const p=(s:number,h:number,out=0):XYZ=>east?[side+out,s,z+h]:[s,side+out,z+h];
      const panel=(l:number,r:number,base:number,top:number,tone:string,out=0)=>
        face([p(l,base,out),p(r,base,out),p(r,top,out),p(l,top,out)],tone);
      const front=facing===(east?3:0);
      for(let j=0;j<count;j++){
        const mid=start+(j+.5)*bay;
        const door=front && !i && Math.abs(mid-(east?entrance.y:entrance.x)-.5)<bay*.51;
        const l=mid-bay*.39,r=mid+bay*.39;
        const base=door?0:2;
        if(j%3===2 && i && !villa)panel(l-.018,r+.018,0,pitch,east?'#674641':warm?'#bc7551':'#768b96');
        panel(l,r,base,pitch-1.6,'#243341');
        panel(l+.016,r-.016,base+.45,pitch-2.6,east?'#32495e':'#53778a');
        panel(l+.016,r-.016,base+.55,base+2.3,'#1d3247');
        if((i*7+j*3+(east?1:0))%5===1)panel(l+.02,mid,base+.5,pitch-2.6,'#d4bc91');
        line(p(mid,base),p(mid,pitch-2),'#d5dedb',.37);
        line(p(l,base),p(r,base),'#f8ebcd',.58);
        if(door){
          face([p(l-.04,9),p(r+.04,9),p(r+.04,9,.1),p(l-.04,9,.1)],'#d7b086');
          line(p(l-.04,9,.1),p(r+.04,9,.1),'#56453c',1);
        }
      }
      const overhang=(tower||villa||front)&&i>0;
      if(overhang){
        const l=start+.025,r=end-.025;
        panel(l,r,0,2.9,east?'#283c53aa':'#42647dbb',.08);
        line(p(l,3,.08),p(r,3,.08),'#e4e7de',.55);
        for(let k=0;k<=count;k++)line(p(l+(r-l)*k/count,0,.08),p(l+(r-l)*k/count,3,.08),'#314051',.42);
        line(p(l,0,.08),p(r,0,.08),'#f8efda',1.25);
      }
      if(overhang && (i+facing+Number(east))%2===0){
        const l=start+.065, r=l+bay*.82;
        panel(l,r,0,1.65,'#996446',.092);
        for(let k=0;k<8;k++){
          const s=l+(r-l)*k/8;
          line(p(s,1.65,.093),p(s,2.6+Math.sin(k*4)*.6,.093),k%2?'#54793a':'#95ae53',.92);
        }
      }
      panel(start,end,pitch-1.3,pitch,'#16243555');
    }
    box(a-.025,b-.025,X-a-dx+.05,Y-b-dy+.05,z+pitch-.7,.85,white);
  }
  const u=X-a-(villa?.14:0),v=Y-b-(villa?.09:0);
  box(a+.02,b+.02,u-.04,v-.04,roof+.2,.25,['#82888a','#969893','#636873']);
  box(a+.07,b+.06,u*.36,v*.38,roof+.5,tower?5:2,white);
  for(let j=0;j<Math.floor(u*8);j++){
    const edge=a+.03+j*.12;
    line([edge,b+.02,roof+.5],[edge,b+v-.02,roof+.5],'#33495a33',.32);
  }
  line([a,b+v,roof+.8],[a+u,b+v,roof+.8],'#fff5dc',1);
  line([a+u,b,roof+.8],[a+u,b+v,roof+.8],'#c7c7ba',1);
  for(let i=0;i<(tower?3:villa?1:3);i++){
    box(a+.06+i*.24,b+v*.61,.17,.19,roof+.5,1.6,graphite);
    box(a+.065+i*.24,b+v*.61,.16,.18,roof+2.1,.38,['#426288','#cedfe5','#98acbc']);
  }
  for(let i=0;i<3;i++)box(X-(villa?.14:0)-.16,b+.08+i*.135,.115,.10,roof+.5,1.6,white);
  if(facing!==0)box(.025,d-.08,w-.05,.06,.6,2.6,garden);
  if(facing!==3)box(w-.08,.025,.06,d-.05,.6,2.6,garden);
  return sheet;
}
