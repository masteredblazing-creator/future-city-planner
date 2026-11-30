import { readFile, writeFile } from 'node:fs/promises';
import { decode, encode } from '../src/persistence/save.ts';
import { buildingFootprint } from '../src/domain/buildings/geometry.ts';

const [mode, input, output] = process.argv.slice(2);
if (!['challenge','free'].includes(mode) || !input || !output) {
  console.error('Usage: node scripts/migrate-d32.mjs <challenge|free> <source.json> <new-file.json>');
  process.exitCode=2;
} else {
  try {
    const raw=(await readFile(input,'utf8')).replace(/^\uFEFF/,'');
    const migrated=decode(raw,mode,true);
    const data=encode(migrated);
    decode(data,mode,true);
    await writeFile(output,data,{encoding:'utf8',flag:'wx'});
    console.log(JSON.stringify({status:'success',mode,from:JSON.parse(raw).schemaVersion,to:4,budget:migrated.budget,day:migrated.day,
      buildings:migrated.buildings.filter(b=>!b.locked).map(b=>({id:b.id,kind:b.kind,anchor:b.anchor,facing:b.facing,
        cells:buildingFootprint(b).cells.length})),output},null,2));
  } catch (error) {
    console.error(JSON.stringify({status:'failed',mode,reason:error.message,sourcePreserved:true}));
    process.exitCode=1;
  }
}
