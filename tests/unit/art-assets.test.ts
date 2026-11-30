import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDINGS, BUILDING_IDS } from '../../src/content/buildings.ts';
import { WORLDS } from '../../src/content/worlds.ts';
import { FACINGS } from '../../src/domain/buildings/geometry.ts';
import { DIRECTIONS, key, STEPS } from '../../src/domain/map/grid.ts';
import { buildNetwork } from '../../src/domain/roads/network.ts';
import { BUILDING_ART, inArtRegion, productionFrame, PRODUCTION_SHEET, usesProductionBridge } from '../../src/rendering/isometric/assets.ts';
import { gridPoint, type Point } from '../../src/rendering/isometric/projection.ts';
import { road } from '../../src/visual-d2/materials.ts';

test('D3 catalog maps every logical building to the 40 valid four-facing frames', () => {
  const frames = new Set<number>();
  for (const kind of BUILDING_IDS) {
    BUILDING_ART[kind].forEach((asset, variant) => {
      assert.deepEqual(asset.footprint, { width: BUILDINGS[kind].width, height: BUILDINGS[kind].height });
      assert.deepEqual(asset.facings, [0, 1, 2, 3]);
      FACINGS.forEach((_, facing) => frames.add(productionFrame(kind, { x: 10, y: 16+variant }, asset.facings[facing])));
    });
  }
  assert.deepEqual([...frames].sort((a,b)=>a-b), Array.from({length:PRODUCTION_SHEET.width / PRODUCTION_SHEET.frameWidth *
    PRODUCTION_SHEET.height / PRODUCTION_SHEET.frameHeight},(_,i)=>i));
  assert.equal(WORLDS.free.sites.filter(usesProductionBridge).length, 1);
  assert.ok(WORLDS.free.sites.filter(usesProductionBridge).every((site) => [site.east,site.west,...site.cells].every(inArtRegion)));
  assert.equal(WORLDS.challenge.sites.filter(usesProductionBridge).length, 0);
});

test('D2 pavement draws an asphalt arm exactly for each of the 16 formal road masks', () => {
  const c = {x:10,y:10};
  for (let mask=0;mask<16;mask++) {
    const cells = [c, ...DIRECTIONS.flatMap((d,i) => mask & (1 << i) ? [{x:c.x+STEPS[d].x,y:c.y+STEPS[d].y}] : [])];
    const node = buildNetwork(cells.map((cell) => ({...cell,locked:false,paid:2}))).get(key(c))!;
    assert.equal(node.kind, 'road');
    assert.equal(node.mask, mask);
    let path: Point[] = [];
    const asphalt: Point[][] = [];
    const recorder = {
      fillStyle:'', beginPath(){path=[];}, moveTo(x:number,y:number){path.push(gridPoint({x,y}));},
      lineTo(x:number,y:number){path.push(gridPoint({x,y}));}, closePath(){},
      fill(){if(this.fillStyle==='#576368') asphalt.push(path);},
      stroke(){}, ellipse(){},
    };
    road(recorder as unknown as CanvasRenderingContext2D,node);
    for (const [i,d] of DIRECTIONS.entries()) {
      const { x,y } = STEPS[d];
      const target = { x:c.x+.5+x*.42, y:c.y+.5+y*.42 };
      const paved = asphalt.some((points) => target.x > Math.min(...points.map((p)=>p.x)) &&
        target.x < Math.max(...points.map((p)=>p.x)) && target.y > Math.min(...points.map((p)=>p.y)) &&
        target.y < Math.max(...points.map((p)=>p.y)));
      assert.equal(paved, !!(mask & (1 << i)), `mask ${mask}, ${d}`);
    }
  }
});
