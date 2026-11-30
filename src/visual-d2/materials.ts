import { DIRECTIONS, key, STEPS } from '../domain/map/grid.ts';
import type { RoadNode } from '../domain/roads/network.ts';
import { project, type Point } from '../rendering/isometric/projection.ts';
import { bridge, HEIGHT, isWater, lots, network, occupancy, WIDTH } from './district.ts';

type Canvas = CanvasRenderingContext2D;
const p = (x: number, y: number, z = 0) => {
  const point = project(x, y);
  return { x: point.x, y: point.y - z };
};
export function fill(ctx: Canvas, points: readonly Point[], color: string | CanvasGradient) {
  ctx.beginPath();
  for (const point of points) ctx.lineTo(point.x, point.y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function quad(ctx: Canvas, x: number, y: number, w: number, d: number, tint: string) {
  fill(ctx, [p(x,y), p(x+w,y), p(x+w,y+d), p(x,y+d)], tint);
}
function line(ctx: Canvas, a: Point, b: Point, tint: string, width: number) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = width;
  ctx.strokeStyle = tint;
  ctx.stroke();
}
function box(ctx: Canvas, x: number, y: number, w: number, d: number, z: number, tints: readonly string[], base = 0) {
  const a = p(x,y,z), b = p(x+w,y,z), c = p(x+w,y+d,z), e = p(x,y+d,z);
  fill(ctx, [b,c,p(x+w,y+d,base),p(x+w,y,base)], tints[1]);
  fill(ctx, [c,e,p(x,y+d,base),p(x+w,y+d,base)], tints[2]);
  fill(ctx, [a,b,c,e], tints[0]);
}
function ellipse(ctx: Canvas, x: number, y: number, rx: number, ry: number, tint: string | CanvasGradient, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fillStyle = tint;
  ctx.fill();
}
function noise(seed: number) {
  const value = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  return ((Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0) % 10007) / 10007;
}
const edge = (y: number, side: number) => side ? (y < 3 ? 13 : 12) : (y < 3 ? 11 : y > 12 ? 9 : 10);

function shoreline(side: number, inset: number) {
  const points = [p(edge(0,side) + inset,0)];
  for (let y = 1; y < HEIGHT; y++) {
    const a = edge(y-1,side) + inset, b = edge(y,side) + inset;
    if (a !== b) points.push(p(a,y),p(b,y));
  }
  points.push(p(edge(HEIGHT-1,side) + inset, HEIGHT));
  return points;
}
function riverPath(ctx: Canvas, left: number, right: number, shift: number) {
  const west = shoreline(0,left);
  const boundary = [...west, ...shoreline(1,right).reverse()];
  ctx.beginPath();
  ctx.moveTo(boundary[0].x, boundary[0].y + shift);
  for (let i = 1; i < boundary.length; i++) {
    const a = boundary[i-1], b = boundary[i], c = boundary[i+1];
    if (!c || i === west.length - 1 || i === west.length) {
      ctx.lineTo(b.x,b.y+shift);
      continue;
    }
    ctx.lineTo(b.x+(a.x-b.x)*.18,b.y+(a.y-b.y)*.18+shift);
    ctx.quadraticCurveTo(b.x,b.y+shift,b.x+(c.x-b.x)*.18,b.y+(c.y-b.y)*.18+shift);
  }
  ctx.closePath();
}
function river(ctx: Canvas) {
  ctx.save();
  const water = ctx.createLinearGradient(-165,123,380,430);
  water.addColorStop(0,'#416f76'); water.addColorStop(.52,'#4c8584'); water.addColorStop(1,'#2e656f');
  for (const [left,right,offset,color] of [
    [-.19,.40,1,'#67754e'], [-.145,.32,2,'#c0a075'], [-.082,.24,4,'#8c7958'], [0,.085,6,water],
  ] as const) {
    riverPath(ctx,left,right,offset);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.clip();
  for (let i = 0; i < 270; i++) {
    const y = noise(i*7+10)*HEIGHT;
    const x = edge(Math.floor(y),0)+noise(i*11+6)*3;
    const a = p(x,y);
    line(ctx,{x:a.x,y:a.y+6},{ x:a.x+2+noise(i*71+5)*16, y:a.y+6 },i%3 ? '#c3ece41a' : '#d5eee02e', i%3 ? .5 : .8);
  }
  ctx.restore();
}

export function road(ctx: Canvas, node: Extract<RoadNode,{kind:'road'}>) {
  const { x,y } = node.road;
  const arms = DIRECTIONS.filter((direction) => node.neighbors.has(direction)).map((direction) => STEPS[direction]);
  const pavement = (width: number, tint: string) => {
    quad(ctx,x+.5-width/2,y+.5-width/2,width,width,tint);
    for (const step of arms) {
      if (step.x) quad(ctx,x+(step.x>0?.5:0),y+.5-width/2,.5,width,tint);
      else quad(ctx,x+.5-width/2,y+(step.y>0?.5:0),width,.5,tint);
    }
  };
  pavement(.82,'#777b69');
  pavement(.76,'#cec3ac');
  pavement(.58,'#e3d6bb');
  pavement(.54,'#576368');
  for (const {x:dx,y:dy} of arms) {
    const X = x+.5, Y = y+.5;
    const distance = node.neighbors.size > 2 ? .37 : .29;
    if (node.neighbors.size < 3) line(ctx,p(X+dx*.1,Y+dy*.1),p(X+dx*distance,Y+dy*distance),'#ddcfa3',.85);
    for (let j = 0; j < 4; j++) {
      const n = -.19+j*.11;
      if (node.neighbors.size > 2) {
        if (dx) quad(ctx, X+dx*.37-.045,Y+n,.09,.055,'#e5dfcb');
        else quad(ctx,X+n,Y+dy*.37-.045,.055,.09,'#e5dfcb');
      }
      const t = .29+j*.06;
      line(ctx,p(X+dx*t-dy*.30,Y+dy*t+dx*.30),p(X+dx*t-dy*.375,Y+dy*t+dx*.375),'#918d802f',.55);
    }
  }
  for (let i = 0; i < 11; i++) {
    const a = p(x+.255+noise(x*151+y*1553+i*11)*.49,y+.255+noise(x*113+y*1453+i*23)*.49);
    ellipse(ctx,a.x,a.y,.43,.28,i%2?'#e4e0b62a':'#253b3e3a');
  }
}

export function tree(ctx: Canvas, x: number, y: number, size: number, seed: number) {
  const at = p(x,y);
  ellipse(ctx,at.x+size*.47,at.y+size*.19,size*.75,size*.26,'#273d364e',.32);
  line(ctx,at,{ x:at.x-1,y:at.y-size*.75 },'#655946',Math.max(1,size*.095));
  for (let i = 0; i < 10; i++) {
    const a = Math.PI*2*i/10;
    const t = size*(.26+.16*noise(seed+i*13));
    const X = at.x+Math.cos(a)*size*.35;
    const Y = at.y-size*.85+Math.sin(a)*size*.30;
    const shade = ctx.createRadialGradient(X-t*.34,Y-t*.42,0,X,Y,t);
    shade.addColorStop(0,['#a5ad6e','#859c60','#8da65e'][(i+seed)%3]);
    shade.addColorStop(.62,['#6c8b50','#6f8d50','#779354'][i%3]);
    shade.addColorStop(1,'#426348');
    ellipse(ctx,X,Y,t,t*.89,shade);
  }
}
export function lamp(ctx: Canvas, x: number, y: number) {
  const a = p(x,y), b = p(x,y,14);
  line(ctx,a,{x:a.x+9,y:a.y+4},'#34413755',1.4);
  line(ctx,a,b,'#495950',1.25);
  line(ctx,b,{x:b.x+4,y:b.y+1},'#495950',1.2);
  ellipse(ctx,b.x+4,b.y+1.4,1.6,.8,'#e8db9e');
}

function bench(ctx: Canvas, x: number, y: number) {
  box(ctx,x,y,.065,.20,2,['#a07c53','#755b40','#81664a']);
  line(ctx,p(x,y,5),p(x,y+.20,5),'#9e7952',1.8);
  line(ctx,p(x,y,2),p(x,y,5),'#5b6858',.9);
  line(ctx,p(x,y+.20,2),p(x,y+.20,5),'#5b6858',.9);
}

export function drawTerrain(ctx: Canvas) {
  const outer = [p(0,0),p(WIDTH,0),p(WIDTH,HEIGHT),p(0,HEIGHT)];
  box(ctx,0,0,WIDTH,HEIGHT,0,['#8b9b64','#677451','#596a51'],-11);
  const grass = ctx.createLinearGradient(-350,180,520,440);
  grass.addColorStop(0,'#a7ad73'); grass.addColorStop(.57,'#919e62'); grass.addColorStop(1,'#a4ac72');
  fill(ctx,outer,grass);
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 14500; i++) {
    const x = noise(i*13+43)*WIDTH, y = noise(i*29+3)*HEIGHT;
    const a = p(x,y);
    const tint = i % 5 ? '#e5d7a43c' : '#52684453';
    ellipse(ctx,a.x,a.y,.28+.84*noise(i*71+51),.27+noise(i*83+13)*.35,tint,.2);
  }
  river(ctx);
  ctx.restore();

  for (const lot of lots) {
    const { anchor, footprint } = lot;
    const commercial = lot.kind === 'shop_local' || lot.kind === 'school_local';
    const lawn = lot.kind === 'home_row' ? '#93a067' : '#9ca66e';
    quad(ctx,anchor.x+.02,anchor.y+.025,footprint.width-.04,footprint.height-.05,commercial ? '#b0a58a' : lawn);
    if (lot.kind === 'park_local') continue;
    const c = footprint.entrance;
    const step = STEPS[footprint.direction];
    if (!network.has(key(footprint.access))) continue;
    if (step.x) quad(ctx,c.x+(step.x>0?.87:-.15),c.y+.35,.28,.30,'#c9b99a');
    else quad(ctx,c.x+.35,c.y+(step.y>0?.87:-.15),.30,.28,'#c9b99a');
  }
  // Small planting beds visually tie neighboring frontages to the street.
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    if (isWater({x,y}) || network.has(key({x,y})) || occupancy.has(key({x,y}))) continue;
    for (const side of DIRECTIONS) {
      const step = STEPS[side];
      const adjacent = { x:x+step.x, y:y+step.y };
      if (!occupancy.has(key(adjacent))) continue;
      const seed = x*311+y*477+step.x*17+step.y*29;
      if (noise(seed) < .35) continue;
      const X = x+(step.x < 0 ? .07 : step.x > 0 ? .78 : .17);
      const Y = y+(step.y < 0 ? .07 : step.y > 0 ? .78 : .17);
      const w = step.x ? .15 : .62, d = step.y ? .15 : .62;
      quad(ctx,X,Y,w,d,'#7c8755');
      for (let i = 0; i < 14; i++) {
        const a = p(X+noise(seed+i*23)*w,Y+noise(seed+i*47)*d);
        ellipse(ctx,a.x,a.y,.7,.55,i%4 ? '#9ca671' : '#c5bd83');
      }
    }
  }
  for (const node of network.values()) if (node.kind === 'road') road(ctx,node);

  // Place river path on the landscape margin. Bridge and road pixels keep their own surface.
  for (let y = 4; y < 13; y++) {
    if (y === 8) continue;
    for (const x of [9,12]) {
      if (isWater({ x,y }) || network.has(key({x,y}))) continue;
      const t = x === 9 ? .20 : .59;
      quad(ctx,x+t,y,.19,1,'#b9aa86');
      quad(ctx,x+t-.028,y,.027,1,'#d7c6a1');
    }
  }
  for (const x of [9,12]) if (!isWater({x,y:8})) {
    const t = x === 9 ? .20 : .59;
    quad(ctx,x+t,8,.19,.11,'#b9aa86');
    quad(ctx,x+t,8.89,.19,.11,'#b9aa86');
  }
}

export function streetObjects() {
  const objects: { depth: number; draw: (ctx: Canvas) => void }[] = [];
  const add = (x: number,y: number, draw: (ctx: Canvas) => void) => {
    const foot = p(x,y);
    objects.push({depth:foot.y+foot.x*.0001,draw});
  };
  for (const [x,y] of [[9.20,6.72],[9.20,10.26],[12.76,6.26],[12.76,10.47]]) {
    add(x,y,ctx=>bench(ctx,x,y));
  }
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const id = key({x,y});
    const node = network.get(id);
    if (node?.kind === 'road' && (x+2*y)%7 === 0) {
      add(x+.85,y+.84,ctx=>lamp(ctx,x+.85,y+.84));
    }
    if (isWater({x,y}) || node || occupancy.has(id)) continue;
    const seed = x*77+y*903;
    const bank = isWater({x:x+1,y}) || isWater({x:x-1,y});
    const grove = ((x<4 && y>9) || (x>16 && y<5) || (x>11 && x<16 && y>12));
    const nearLot = DIRECTIONS.some((side) => occupancy.has(key({x:x+STEPS[side].x,y:y+STEPS[side].y})));
    const planted = (bank && y>2 && y<15 && noise(seed)>.64) || (grove && noise(seed)>.30) || (nearLot && noise(seed)>.61);
    if (!planted) {
      if (noise(seed)>.82) add(x+.43,y+.64,ctx=>tree(ctx,x+.43,y+.64,3.5,seed));
      continue;
    }
    const X = x+(bank ? (isWater({x:x+1,y}) ? .67 : .34) : .2+noise(seed+4)*.57), Y = y+.23+noise(seed+37)*.53;
    const size = (nearLot && !bank ? 9 : 13)+noise(seed+19)*10;
    add(X,Y,ctx=>tree(ctx,X,Y,size,seed));
    if (grove && noise(seed+29)>.52) add(x+.17,y+.83,ctx=>tree(ctx,x+.17,y+.83,size*.66,seed+2));
  }
  return objects;
}

export function drawBridge(ctx: Canvas, { x,y } = bridge.cells[0]) {
  const z = (along: number) => 8 * Math.max(0,Math.min(1,along,4-along));
  const deck = (along: number, across: number, offset = 0) => p(x+along,y+across,z(along)+offset);
  const strip = (a: number,b: number,from: number,to: number,tint: string,offset = 0) =>
    fill(ctx,[deck(a,from,offset),deck(b,from,offset),deck(b,to,offset),deck(a,to,offset)],tint);
  fill(ctx,[p(x+.42,y+.45),p(x+3.82,y+.45),p(x+4.14,y+1.10),p(x+.7,y+1.10)],'#16353851');
  for (const a of [.85,3.01]) box(ctx,x+a,y+.19,.15,.64,6,['#bcb098','#887b68','#a0957f'],-4);
  for (const [a,b] of [[0,1],[1,3],[3,4]]) {
    fill(ctx,[deck(a,.88),deck(b,.88),deck(b,.88,-4),deck(a,.88,-4)],'#878878');
    strip(a,b,.12,.88,'#c9bea8');
    strip(a,b,.215,.785,'#e2d4b9',.1);
    strip(a,b,.23,.77,'#576368',.2);
  }
  for (let a = .22; a<3.9; a+=.41) {
    line(ctx,deck(a,.5,.35),deck(a+.18,.5,.35),'#ddcfa3',.85);
  }
  for (const edge of [.145,.855]) {
    for (let i = 1; i < 16; i++) {
      const a = i*.25;
      line(ctx,deck(a,edge),deck(a,edge,5),'#465b55',1);
      if (i>1) line(ctx,deck(a-.25,edge,5),deck(a,edge,5),'#465b55',1.15);
    }
  }
}
