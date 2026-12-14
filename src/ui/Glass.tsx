import { residence, renderHome } from '../rendering/isometric/residences.ts';
import type { Cell } from '../domain/map/grid.ts';
import type { Facing } from '../domain/buildings/geometry.ts';
import { useRef, useMemo } from 'react';
import { BUILDING_ART, SPATIAL_SHEET } from '../rendering/isometric/assets.ts';
import type { BuildingId } from '../content/buildings.ts';
import models from '../visual-d2/architecture-d2.webp?inline';
import sites from '../visual-d32/sites.webp?inline';

export function ModelBadge({kind, facing = 0, expanded = false, anchor}: {
  kind: BuildingId; facing?: Facing; expanded?: boolean; anchor?: Cell;
}) {
  const style = residence(kind,anchor ?? {x:0,y:0});
  const warm = !!anchor && ((anchor.x*3+anchor.y)&2)!==0;
  const model = useMemo(()=>style ? renderHome(kind,facing,style,warm).toDataURL() : null,[kind,facing,style,warm]);
  if(model) return <span aria-hidden="true" className="model-window">
    <img key={facing} className="model-frame" alt="" src={model} style={{marginTop:style==='tower'?'-5%':'-7%',width:style==='tower'?'77%':'123%'}} />
  </span>;
  const site = kind === 'home_midrise' || (expanded && kind in SPATIAL_SHEET.rows);
  const row = site ? SPATIAL_SHEET.rows[kind as keyof typeof SPATIAL_SHEET.rows]
    : BUILDING_ART[kind as keyof typeof BUILDING_ART][0].row;
  return <span aria-hidden="true" className="model-window">
    <span key={facing} className={site ? "model-frame site-frame" : "model-frame"} style={{
      backgroundImage: 'url(' + (site ? sites : models) + ')',
      backgroundSize: site ? '400% 400%' : '400% 1000%',
      backgroundPosition: (facing * 100 / 3) + '% ' + (row * 100 / (site ? 3 : 9)) + '%',
      aspectRatio: site ? '576/528' : '376/368',
    }} />
  </span>;
}

// Elevation contours outside the playable board.
export function Contours() {
  return <svg className="contours" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <path id="slope" d="M-560 -80 C-170 220 -40 -260 200 -148 S385 -71 385 125 S655 285 526 445 S327 445 184 674 S-252 703 -455 956"/>
      <g id="relief" fill="none" stroke="currentColor">
        {Array.from({length:31},(_,i)=><use key={i} href="#slope"
          strokeWidth={i%5===0?1.45:.72}
          transform={`translate(${-i*16} ${-i*6}) rotate(${i*.58} 100 125)`}/>)}
      </g>
    </defs>
    <use href="#relief" transform="translate(82 10) rotate(7)"/>
    <use href="#relief" transform="translate(1480 858) rotate(190)"/>
    <use href="#relief" transform="translate(545 1170) rotate(-76)" opacity=".65"/>
    <use href="#relief" transform="translate(1040 -380) rotate(84)" opacity=".55"/>
  </svg>;
}

/** Capture only after horizontal intent, leaving taps, keyboard and vertical scrolling native. */
export function InspectorSwitch({analysis, change}: {
  analysis: boolean; change: (value: boolean) => void;
}) {
  const start = useRef<number | null>(null);
  return <div className="panel-tabs" aria-label="右侧面板"
    onPointerDown={event => {
      if (event.isPrimary && event.button === 0) start.current = event.clientX;
    }}
    onPointerMove={event => {
      const tabs = event.currentTarget;
      if (!event.isPrimary || !event.buttons || start.current === null) return;
      if (!tabs.hasPointerCapture(event.pointerId)) {
        if (Math.abs(event.clientX - start.current) < 5) return;
        tabs.setPointerCapture(event.pointerId);
      }
      const box = tabs.getBoundingClientRect();
      const offset = Math.max(0, Math.min(box.width / 2 - 1, event.clientX - box.left - box.width / 4));
      tabs.style.setProperty('--drag', offset + 'px');
      tabs.classList.add('dragging');
    }}
    onPointerUp={event => {
      if (!event.isPrimary) return;
      start.current = null;
      const tabs = event.currentTarget;
      if (!tabs.classList.contains('dragging')) return;
      const box = tabs.getBoundingClientRect();
      const next = event.clientX >= box.left + box.width / 2;
      change(next);
      tabs.querySelectorAll('button')[Number(next)]?.focus({preventScroll:true});
    }}
    onLostPointerCapture={event => {
      if (event.target !== event.currentTarget) return;
      event.currentTarget.classList.remove('dragging');
      event.currentTarget.style.removeProperty('--drag');
      start.current = null;
    }}>
    <button type="button" aria-pressed={!analysis} onClick={() => change(false)}>地块详情</button>
    <button type="button" aria-pressed={analysis} onClick={() => change(true)}>城市分析</button>
  </div>;
}

