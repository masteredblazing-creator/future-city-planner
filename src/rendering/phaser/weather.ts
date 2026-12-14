import type Phaser from 'phaser';
import { landAt } from '../../domain/map/grid.ts';
import { project } from '../isometric/projection.ts';

let preference: boolean | undefined;
export function weatherEnabled() {
  return preference ?? !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function toggleWeather(enabled:boolean) { preference=enabled; }

// Paint once, then batch translucent images with Phaser's normal sprite renderer.
function texture(scene:Phaser.Scene, kind:'snow'|'rain'|'ring') {
  const id='weather-'+kind;
  if(scene.textures.exists(id)) return id;
  const tex=scene.textures.createCanvas(id,64,64)!;
  const ctx=tex.context;
  if(kind==='ring'){
    ctx.strokeStyle='#dbfcff';
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.arc(32,32,28,0,Math.PI*2);
    ctx.stroke();
  } else if(kind==='rain'){
    const beam=ctx.createLinearGradient(0,0,0,64);
    beam.addColorStop(0,'rgba(200,227,242,0)');
    beam.addColorStop(.85,'#d5efff');
    beam.addColorStop(1,'#faffff');
    ctx.fillStyle=beam;
    ctx.fillRect(8,0,48,64);
  } else {
    const flake=ctx.createRadialGradient(32,32,0,32,32,32);
    flake.addColorStop(0,'#fff');
    flake.addColorStop(.42,'#fff');
    flake.addColorStop(.64,'rgba(246,253,255,.77)');
    flake.addColorStop(1,'rgba(188,218,245,0)');
    ctx.fillStyle=flake;
    ctx.fillRect(0,0,64,64);
  }
  tex.refresh();
  return id;
}

export function startWeather(scene:Phaser.Scene, kind:'snow'|'rain', size:number) {
  const rain=kind==='rain';
  const camera=scene.cameras.main;
  const id=texture(scene,kind);
  const particles=Array.from({length:rain?420:300},()=>{
    const depth=Math.random()**2;
    const image=scene.add.image(0,0,id).setDepth(9700).setVisible(false);
    return { image,depth,x:Math.random(),y:Math.random(),phase:Math.random()*6.28,
      speed:(rain?470:29)*(1+depth*1.1+Math.random()*.4) };
  });

  // Ripples stay in world space, below bridge decks, even during zoom and pan.
  const river=[];
  if(rain) for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    if(landAt({x,y},size).terrain==='water') river.push({x,y});
  }
  const rings=river.map(({x,y})=>({
    x,y,phase:Math.random()*2,cycle:1.2+Math.random()*1.6,
    image:scene.add.image(0,0,texture(scene,'ring')).setDepth(1).setVisible(false)
  }));
  let time=0,visible=false;
  const tick=(_now:number,ms:number)=>{
    if(!weatherEnabled()){
      if(visible){
        for(const p of particles) p.image.setVisible(false);
        for(const r of rings) r.image.setVisible(false);
        visible=false;
      }
      return;
    }
    visible=true;
    const dt=Math.min(ms,50)/1000;
    time+=dt;
    const {width:w,height:h,scrollX,scrollY,zoom:z}=camera;
    const cx=scrollX+w/2,cy=scrollY+h/2;
    const gust=Math.sin(time*.67)*.09+Math.sin(time*.23)*.14;
    const count=Math.min(particles.length,Math.ceil(w*h/(rain?2050:2950)));
    const scale=Math.min(1.2,Math.sqrt(z));
    for(let i=0;i<particles.length;i++){
      const p=particles[i];
      if(i>=count){if(p.image.visible)p.image.setVisible(false);continue;}
      const slope=rain?-.25+gust*.3:gust+.33*Math.sin(time*1.25+p.phase)+.19;
      const step=dt*p.speed*scale;
      p.x=(1+p.x+slope*step/(w+64))%1;
      p.y=(p.y+step/(h+64))%1;
      const x=cx+(p.x-.5)*(w+64)/z,y=cy+(p.y-.5)*(h+64)/z;
      // Fade along the diamond edge when the entire city fits on screen.
      const edge=Math.min(y,size*32-y)-Math.abs(x)/2;
      if(edge < -15){p.image.setVisible(false);continue;}
      const d=p.depth;
      const radius=(2.7+5.5*d)*scale/z;
      p.image.setVisible(true).setPosition(x,y)
        .setAlpha(Math.min(1,(edge+15)/32)*(rain?.32+.46*d:.63+.36*d));
      if(rain) p.image.setRotation(-Math.atan(slope)).setDisplaySize((1.1+d)*scale/z,(12+20*d)*scale/z);
      else p.image.setDisplaySize(radius,radius);
    }
    for(const r of rings){
      r.phase+=dt;
      if(r.phase>=r.cycle){
        r.phase=0;
        const at=project(r.x+.25+Math.random()*.5,r.y+.25+Math.random()*.5);
        r.image.setPosition(at.x,at.y);
      }
      const t=r.phase/.62;
      if(t>=1 || !r.image.y){r.image.setVisible(false);continue;}
      const width=3+t*17;
      r.image.setVisible(true).setDisplaySize(width,width*.5).setAlpha(.85*(1-t));
    }
  };
  scene.events.on('update',tick);
  scene.events.once('shutdown',()=>scene.events.off('update',tick));
}
