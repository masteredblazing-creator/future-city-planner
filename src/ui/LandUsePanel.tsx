import { landUse, landUseExamples } from '../domain/land-use.ts';
import type { SessionState } from '../application/session.ts';

export function LandUsePanel({state}:{state:SessionState}) {
  const m=landUse(state.index,state.simulation);
  const number=(value:number|null)=>value===null?'暂无数据':value.toFixed(2);
  const pct=(value:number|null)=>value===null?'暂无数据':`${(value*100).toFixed(1)}%`;
  const rows=[
    ['可建设土地',`${m.buildable} 格`],['建筑覆盖率',`${pct(m.coverage)} · ${m.buildings} 格`],
    ['人口 / 居住用地',`${m.population} 人 / ${m.housing} 格`],['人口密度',`${number(m.density)} 人 / 可建设格`],
    ['居住用地承载力',`${number(m.housingEfficiency)} 人容量 / 居住格`],['公共绿地',`${m.parks} 格`],
    ['人均公共绿地',m.parkPerPerson===null?'暂无人口':`${number(m.parkPerPerson)} 格 / 人`],
    ['道路 / 商业用地',`${m.roads} / ${m.commerce} 格`],['学校用地',`${m.schools} 格 · ${pct(m.serviceLand)}`],
    ['学校服务',`${m.served} / ${m.schoolCapacity} 人 · 覆盖 ${pct(m.schoolCoverage)}`],
  ];
  const comparison=[
    ['住宅容量',...landUseExamples.map(p=>`${p.capacity} 人`)],
    ['建筑覆盖率',...landUseExamples.map(p=>`${p.housing+p.school}%`)],
    ['公园 / 道路',...landUseExamples.map(p=>`${p.park} / ${p.road} 格`)],
    ['剩余土地',...landUseExamples.map(p=>`${p.unused} 格`)],
    ['满住时学校覆盖',...landUseExamples.map(p=>pct(p.coverage))],
    ['未获学校服务',...landUseExamples.map(p=>`${p.unserved} 人`)],
  ];
  return <section className="land-use-panel" aria-label="土地利用分析">
    <h3>土地利用分析</h3>
    <dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className="detail-copy">统计面积扣除河流和禁建缓冲带。建筑覆盖计住宅、商业及学校用地。公共绿地只计公园，住宅庭院和河岸缓冲带另属各自用地。</p>
    <details>
      <summary>比较两种 100 格街区</summary>
      <table><thead><tr><th>指标</th><th>独栋</th><th>联排与多层</th></tr></thead>
      <tbody>{comparison.map(([label,a,b])=><tr key={label}><th scope="row">{label}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
      <p className="detail-copy">两案共用一条街道、一个公园和一所 72 人学校。混合布局借助较深地块，同样道路用地可容纳更多住户。满住时需为更多居民补充服务。</p>
    </details>
  </section>;
}
