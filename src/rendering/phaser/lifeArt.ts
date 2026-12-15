import type Phaser from 'phaser';
export const sheet='street-life';
const colors=['#fff3d5','#e45c3f','#3785ab','#ffc552','#50666e','#8cc9b6'];
type Pen=CanvasRenderingContext2D;
function oval(p:Pen,c:string,x:number,y:number,w:number,h:number){
  p.fillStyle=c;p.beginPath();p.ellipse(x,y,w,h,0,0,Math.PI*2);p.fill();
}
function car(p:Pen,angle:number,color:string){
  const cos=Math.cos(angle),sin=Math.sin(angle);
  function point(a:number,b:number,h:number){
    const x=a*cos-b*sin,y=a*sin+b*cos;
    return [x-y,(x+y)*.5-h] as const;
  }
  type Point=ReturnType<typeof point>;
  function face(c:string,...pts:Point[]){
    p.beginPath();p.fillStyle=c;for(const pt of pts)p.lineTo(...pt);p.closePath();p.fill();
  }
  const side=cos-sin>=0?1:-1,front=cos+sin>=0?1:-1;
  const s=side*2.7,e=front*6;
  function box(l:number,w:number,h:number){
    return [point(-l,-w,h),point(l,-w,h),point(l,w,h),point(-l,w,h)];
  }
  p.save();p.translate(1,1);face('#132c3880',...box(6.6,3.3,0));p.restore();
  for(const a of [-3.8,3.8])oval(p,'#182832',...point(a,s,1.2),1.35,1.45);
  const wall=[point(-6,s,1),point(6,s,1),point(6,s,3.6),point(-6,s,3.6)];
  face(color,...wall);face('#13293d66',...wall);
  face(color,point(e,s,1),point(e,-s,1),point(e,-s,3.6),point(e,s,3.6));
  face(color,...box(6,2.7,3.6));
  face('#233e50',point(-4,s,3.6),point(4,s,3.6),point(2,s*.8,6),point(-2,s*.8,6));
  face('#568497',point(e*.67,s,3.6),point(e*.67,-s,3.6),point(e/3,-s*.8,6),point(e/3,s*.8,6));
  face(color,...box(2,s*.8,6));face('#ffffff50',...box(2,s*.8,6));
  for(const b of [-1.8,1.8])oval(p,e>0?'#fffde1':'#fc4227',...point(e,b,2.7),.85,.55);
}
function walker(p:Pen,phase:number,color:string){
  const stride=Math.sin(phase)*1.45,y=-5-Math.abs(Math.sin(phase))*.55;
  oval(p,'#15323e66',.85,0,2.6,1);
  p.lineWidth=1.16;p.lineCap='round';
  for(const sign of [-1,1]){
    p.beginPath();p.strokeStyle='#253547';p.moveTo(0,y+1);p.lineTo(sign*stride,sign*.44);p.stroke();
    oval(p,'#edbe87',sign*(1.35-stride*.32),y+1,.61,.85);
  }
  oval(p,color,0,y,1.6,2.32);oval(p,'#db9a68',0,y-2.85,1.26,1.37);
  oval(p,'#3d302b',-.18,y-3.46,1.39,1.12);
}
export function createLifeArt(scene:Phaser.Scene){
  if(scene.textures.exists(sheet))return;
  const tex=scene.textures.createCanvas(sheet,16*80,13*80)!;
  const p=tex.context;
  for(let row=0;row<13;row++)for(let i=0;i<16;i++){
    p.save();p.translate(i*80+40,row*80+40);p.scale(3,3);
    if(row<6)car(p,i*Math.PI/8,colors[row]);
    else if(row<12)walker(p,i*Math.PI/8,colors[row-6]);
    else for(let j=0;j<27;j++){
      const x=j*17%19-10,y=Math.sin(j*2)*3,h=2+j%4;
      p.beginPath();p.moveTo(x,y);p.quadraticCurveTo(x+.1*i,y-h*.6,x+.31*i+Math.sin(j),y-h+i*.096);
      p.lineWidth=.75;p.strokeStyle=['#537643','#edf299','#c8dd7f'][j%3];p.stroke();
    }
    p.restore();tex.add(row*16+i,0,i*80,row*80,80,80);
  }
  tex.refresh();
}
