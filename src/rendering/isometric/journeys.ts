import type {Journey} from '../../domain/mobility.ts';
import type {CityAssessment} from '../../domain/simulation.ts';
import type {CityIndex} from '../../domain/city.ts';
import {roadEdgeId} from '../../domain/roads/network.ts';

export type Movement=Pick<CityAssessment,'school'|'jobs'>;
export interface Waypoint {x:number;y:number;z:number}
export interface Trip {walk:boolean;path:Waypoint[];people:number;load:number;seed:number}

export function travelRoutes(index:CityIndex,flow:Movement){
  const trips:Trip[]=[];
  const loads=new Map(flow.jobs.traffic.map(e=>[e.id,e.load]));
  function add(j:Journey,walk:boolean){
    if(!j.count || !j.path.length)return;
    if(j.path.length===1)walk=true;
    let load=0;
    const line=j.path.map((id,i)=>{
      const node=index.network.get(id)!;
      if(i)load=Math.max(load,loads.get(roadEdgeId(j.path[i-1],id))??0);
      return {x:node.cell.x+.5,y:node.cell.y+.5,z:0};
    });
    const first=line[0],last=line[line.length-1];
    const door=(p:Waypoint,c:Journey['origin'])=>({x:p.x+(c.x+.5-p.x)*.46,y:p.y+(c.y+.5-p.y)*.46,z:0});
    const start=door(first,j.origin),end=door(last,j.destination);
    if(walk && line.length===1) {
      line.unshift(start);line.push(end);
    }
    const seed=[...j.from+'|'+j.to].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,17);
    for(const back of [false,true]){
      const points=back?[...line].reverse():line;
      const lane=j.path.length===1?0:walk?.328:.122;
      const offset=points.map((p,i)=>{
        const a=points[i-1]??p,b=points[i+1]??p;
        const x=p.x-Math.sign(b.y-a.y)*lane,y=p.y+Math.sign(b.x-a.x)*lane;
        return {x,y,z:0};
      });
      if(walk && j.path.length>1){
        offset.unshift(back?end:start);
        offset.push(back?start:end);
      }
      // Insert ramp breakpoints at the same offsets as the bridge artwork.
      const path:Waypoint[]=[];
      for(let i=0;i<offset.length;i++){
        const a=offset[i-1],b=offset[i];
        const node=index.network.get(Math.floor(b.x)+','+Math.floor(b.y));
        const prev=a && index.network.get(Math.floor(a.x)+','+Math.floor(a.y));
        const bridge=node?.kind==='bridge'?node:prev?.kind==='bridge'?prev:null;
        if(bridge && a){
          const left=bridge.site.cells[0].x;
          const height=(x:number)=>8*Math.max(0,Math.min(1,x-left,left+4-x));
          const boundary=Math.max(Math.floor(a.x),Math.floor(b.x));
          if(Math.abs(b.x-a.x)>.5)path.push({x:boundary,y:b.y,z:height(boundary)});
          b.z=height(b.x);
        }
        path.push(b);
      }
      trips.push({walk,path,people:j.count,load,seed:seed+(back?719:0)});
    }
  }
  for(const j of flow.jobs.journeys)add(j,false);
  for(const j of flow.school.journeys)add(j,true);
  return trips;
}
