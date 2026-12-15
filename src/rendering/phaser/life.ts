import type Phaser from 'phaser';
import type { Session } from '../../application/session.ts';
import { landAt, key } from '../../domain/map/grid.ts';
import { travelRoutes, type Movement, type Trip } from '../isometric/journeys.ts';
import { project } from '../isometric/projection.ts';
import { createLifeArt, sheet } from './lifeArt.ts';
import { PLANT_FRAME } from '../isometric/production.ts';

type Sprite=Phaser.GameObjects.Image;
const tau=Math.PI*2;
const hash=(n:number)=>((Math.imul(n^0x52ab,198491317)>>>0)%997)/997;
const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let play:boolean|undefined;
export const isPlaying=()=>play??!media?.matches;
export function setPlaying(value:boolean){play=value;}
function itinerary(trip:Trip){
  const lengths=[0];
  for(let i=1;i<trip.path.length;i++){
    const a=trip.path[i-1],b=trip.path[i];
    lengths.push(lengths[i-1]+Math.hypot(b.x-a.x,b.y-a.y));
  }
  return {...trip,lengths,total:lengths[lengths.length-1]};
}
function gust(x:number,y:number,t:number){
  const u=(t-x/246-y/650+30)%11;
  return u>4.6?0:Math.sin(Math.PI*u/4.6)**2*(.82+.18*Math.sin(u*6+y*.06));
}

export function animateCity(scene:Phaser.Scene,session:Session,structures:Map<string,Sprite>,atlas:boolean){
  createLifeArt(scene);
  const actors:Sprite[]=[],grass:Sprite[]=[];
  const trees:{img:Sprite;x:number;y:number}[]=[];
  let streams:{route:ReturnType<typeof itinerary>;phase:number;speed:number;color:number}[]=[];
  let time=0;
  const cam=scene.cameras.main;
  function refresh(flow:Movement=session.get().simulation,environment=true){
    const {index}=session.get();
    const routes=travelRoutes(index,flow).map(itinerary);
    // Large cities still get both modes before the second sampling pass.
    routes.sort((a,b)=>b.people-a.people||a.seed-b.seed);
    streams=[];
    // One moving symbol is a sample of an assigned flow, not a vehicle census.
    const pedestrians=routes.filter(r=>r.walk),cars=routes.filter(r=>!r.walk);
    const balanced=Array.from({length:Math.max(cars.length,pedestrians.length)},(_,i)=>[cars[i],pedestrians[i]]).flat().filter(Boolean);
    for(let n=0;n<4;n++)for(const route of balanced){
      const cap=Math.min(Math.ceil(route.people/(route.walk?7:5)),Math.max(1,Math.floor(route.total/(route.walk?.55:1.15))));
      if(n>=cap || streams.length>=96)continue;
      const speed=(route.walk?.58:1.95)/(1+Math.max(0,route.load-.55)*.8);
      streams.push({route,phase:(hash(route.seed)+n/cap)%1,speed,color:(route.seed+3*n)%6});
    }
    for(let i=actors.length;i<streams.length;i++)actors.push(scene.add.image(0,0,sheet,0).setScale(1/3).setVisible(false));
    for(let i=streams.length;i<actors.length;i++)actors[i].setVisible(false);
    if(!environment)return;
    for(const t of trees)if(t.img.active&&t.img.rotation){
      t.img.setRotation(0).setPosition(t.x-PLANT_FRAME.anchor.x,t.y-PLANT_FRAME.anchor.y);
    }
    trees.length=0;
    for(const [id,img] of structures){
      if(!id.startsWith('plant:')||img.texture.key.endsWith('lamp'))continue;
      trees.push({img,x:img.x+PLANT_FRAME.anchor.x,y:img.y+PLANT_FRAME.anchor.y});
    }
    let used=0;
    const size=index.world.size;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const seed=x*71+y*239;
      if(hash(seed)>.22)continue;
      const c={x,y},id=key(c),land=landAt(c,size);
      if(land.reserve||land.buffer||land.terrain!=='grass'||index.network.has(id)||index.occupancy.has(id))continue;
      const pt=project(x+.33+hash(seed+3)*.34,y+.33+hash(seed+5)*.34);
      const img=grass[used]??=scene.add.image(0,0,sheet,192).setDepth(1.1).setScale(.36);
      img.setPosition(pt.x,pt.y).setVisible(false);
      used++;
    }
    for(const img of grass.splice(used))img.destroy();
  }
  function frame(_now:number,delta:number){
    if(isPlaying())time+=Math.min(delta,65)/1000;
    if(atlas&&isPlaying()){
      const k=(1-Math.cos(time*tau/42))*.5;
      const focus=project(10.5+7*k,13.5-3.5*k+Math.sin(time*tau/21)*.62);
      cam.setZoom(1.78+.19*Math.sin(time*tau/42)).centerOn(focus.x,focus.y);
    }
    const cx=cam.scrollX+cam.width/2,cy=cam.scrollY+cam.height/2;
    const rx=cam.width/(2*cam.zoom)+45,ry=cam.height/(2*cam.zoom)+45;
    for(const img of grass){
      if(cam.zoom<.44||Math.abs(img.x-cx)>rx||Math.abs(img.y-cy)>ry){img.visible=false;continue;}
      const w=gust(img.x,img.y,time);
      img.setVisible(true).setFrame(192+Math.round(15*w)).setAlpha(.26+.63*w);
    }
    for(const {img,x,y} of trees){
      if(Math.abs(x-cx)>rx||Math.abs(y-cy)>ry)continue;
      const a=gust(x,y,time)*.087;
      const {x:px,y:py}=PLANT_FRAME.anchor;
      // Compensate for rotation about the texture corner to keep roots stationary.
      img.setRotation(a).setPosition(x-px*Math.cos(a)+py*Math.sin(a),y-px*Math.sin(a)-py*Math.cos(a));
    }
    for(let i=0;i<streams.length;i++){
      const {route:r,phase,speed,color}=streams[i];
      const img=actors[i];
      const d=(time*speed+phase*(r.total+.38))%(r.total+.38);
      if(d>=r.total){img.visible=false;continue;}
      let j=1;
      while(j<r.lengths.length-1 && r.lengths[j]<d)j++;
      const a=r.path[j-1],b=r.path[j];
      const u=(d-r.lengths[j-1])/Math.max(.0001,r.lengths[j]-r.lengths[j-1]);
      const x=a.x+u*(b.x-a.x),y=a.y+u*(b.y-a.y),z=a.z+u*(b.z-a.z);
      const px=(x-y)*32,py=(x+y)*16;
      if(Math.abs(px-cx)>rx||Math.abs(py-cy)>ry){img.visible=false;continue;}
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      const f=r.walk?Math.floor(time*22+i*7)%16:(Math.round(angle*16/tau)+16)%16;
      // Fade duplicate samples sharing a lane. Opposing lanes remain independent.
      let alpha=Math.min(1,d*6,(r.total-d)*6);
      const gap=r.walk?4:15;
      for(let k=0;k<i;k++){
        const other=actors[k];
        if(!other.visible||other.alpha<.45||streams[k].route.walk!==r.walk)continue;
        const dx=px-other.x,dy=2*(py-z-other.y);
        if(Math.abs(dx)>gap||Math.abs(dy)>gap)continue;
        const along=Math.cos(angle)*(dx+dy)+Math.sin(angle)*(dy-dx);
        const across=Math.cos(angle)*(dy-dx)-Math.sin(angle)*(dx+dy);
        if(Math.abs(across)<gap*.85)alpha=Math.min(alpha,Math.max(0,Math.abs(along)/gap*2-1.6));
      }
      img.setVisible(alpha>0).setFrame((color+(r.walk?6:0))*16+f).setPosition(px,py-z)
        .setAlpha(alpha).setDepth(10+py+(z>0?95:1));
    }
  }
  refresh();
  scene.events.on('update',frame);
  scene.events.once('shutdown',()=>scene.events.off('update',frame));
  return refresh;
}
