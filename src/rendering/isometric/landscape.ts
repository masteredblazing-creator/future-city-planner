import { landAt } from '../../domain/map/grid.ts';

const surfaces = new Map<number,HTMLCanvasElement>();
function hash(x:number,y:number) {
  let a = Math.imul(1234567+x, 11793) ^ Math.imul(987654+y, 137739);
  a = Math.imul(a^(a>>>16),0x45d9f3b);
  return ((a^(a>>>16)) & 65535)/65536;
}
function field(x:number,y:number) {
  const a=Math.floor(x),b=Math.floor(y);
  let u=x-a,v=y-b;
  u=u*u*(3-2*u);v=v*v*(3-2*v);
  return (hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v;
}

// Sample in world coordinates across parcel boundaries. Only immutable terrain is cached.
export function landscape(size:number) {
  const cached=surfaces.get(size);
  if(cached) return cached;
  const surface=document.createElement('canvas');
  const width=surface.width=size*64, height=surface.height=size*32;
  const ctx=surface.getContext('2d')!;
  const image=ctx.createImageData(width,height);
  const data=image.data;
  const lots=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>landAt({x,y},size)));
  for(let j=0;j<height;j++){
    const reach=Math.min(2*j+1,width-2*j-1);
    for(let i=width/2-reach;i<width/2+reach;i++){
      const x=(i+.5-width/2)/64+(j+.5)/32,y=(j+.5)/32-(i+.5-width/2)/64;
      const a=Math.floor(x),b=Math.floor(y);
      const land=lots[b][a];
      const grain=hash(i,j)-.5;
      const broad=field(i/109,j/68)-.5;
      const patch=field(i/23,j/13)-.5;
      const fine=field(i/4,j/2)-.5;
      const light=grain*21+fine*15+patch*11+broad*24;
      let r=134+light+patch*13,g=163+light,bv=94+light*.7;
      if(land.buffer){
        r=102+light;g=146+light;bv=79+light;
        if(land.terrain==='sand'){ r=201+light;g=182+light;bv=131+light; }
      }
      if(land.terrain==='water'){
        const distance=Math.min(
          lots[b][a-1]?.terrain==='water'?2:x-a,
          lots[b][a+1]?.terrain==='water'?2:a+1-x,
          b && lots[b-1][a].terrain!=='water'?y-b:2,
          b<size-1 && lots[b+1][a].terrain!=='water'?b+1-y:2);
        const edge=distance+patch*.14+fine*.04+grain*.02;
        const shallow=Math.max(0,1-edge*1.55);
        const wave=field(i/8,j*1.35);
        const glint=Math.max(0,wave-.73)*164;
        const luminance=glint+wave*12+patch*9+broad*15;
        r=35+shallow*64+luminance;g=104+shallow*66+luminance;bv=125+shallow*29+luminance;
        if(edge<.12){
          const rock=light*1.65+(edge<.065?4:-38);
          r=167+rock;g=152+rock;bv=118+rock;
        } else if(edge<.144){r+=54;g+=51;bv+=39;}
      }
      const k=(j*width+i)*4;
      data[k]=r;data[k+1]=g;data[k+2]=bv;data[k+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  surfaces.set(size,surface);
  return surface;
}

// Leaf clusters are baked once per species, with a cool underside and sunlit tips.
export function canopy(ctx:CanvasRenderingContext2D, height:number, seed:number) {
  const radius=height*.46;
  const ellipse=(x:number,y:number,w:number,h:number,tint:string,angle=0)=>{
    ctx.fillStyle=tint;ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,Math.PI*2);ctx.fill();
  };
  ellipse(height*.54,height*.22,height*.8,radius*.58,'#192f4052',.36);
  ellipse(height*.62,height*.25,height*.6,radius*.44,'#152f3b44',.36);
  ctx.fillStyle='#544534';ctx.fillRect(-.78,-height*.85,1.55,height);
  const colors=seed===21?['#244535','#3e6635','#72913a','#aacc55','#d1e578']:
    ['#153c34','#23543b','#477d40','#79a848','#b3d765'];
  for(let n=0;n<40;n++){
    const u=hash(n,seed)*2-1,v=hash(seed,n)*2-1;
    if(u*u+v*v>1)continue;
    const x=u*radius*.84, y=-height*.72+v*radius;
    const s=radius*(.26+hash(n+7,seed)*.28);
    const tone=Math.min(3,Math.max(0,Math.round(1.3-u-v)));
    ellipse(x,y,s,s*.94,colors[tone]);
    for(let k=0;k<26;k++){
      const t=hash(n*27+k,seed)*6.28;
      const d=hash(k+seed,n);
      const dx=Math.cos(t)*d,dy=Math.sin(t)*d;
      const shade=Math.min(4,Math.max(0,tone+Math.round(-dx-dy+.2)));
      ellipse(x+dx*s,y+dy*s,.26+s*.17,.21+s*.124,colors[shade],t);
    }
  }
}
