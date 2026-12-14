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

export function Skyline() {
  return <svg className="skyline" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="mist" x2="0" y2="1"><stop stopColor="white"/><stop offset="1" stopColor="#f8ffff" stopOpacity="0"/></linearGradient>
      <linearGradient id="ridge" x2=".15" y2="1"><stop stopColor="#6cbbd4"/><stop offset="1" stopColor="#c4edff"/></linearGradient>
      <path id="cloud" fill="url(#mist)" d="M0 94Q9 61 54 64Q66 23 112 37C141 -18 240 -12 253 49Q292 33 319 72Q361 66 388 103L0 120Z"/>
      <path id="gull" d="M0 0Q9 -1 14 6Q21 -2 32 0Q21 1 14 10Q9 3 0 0" fill="#477b9e"/>
    </defs>
    <g opacity=".68">
      <use href="#cloud" transform="translate(-82 166) scale(1.4)"/>
      <use href="#cloud" transform="translate(310 180) scale(.46)"/>
      <use href="#cloud" transform="translate(946 192) scale(.78)"/>
      <use href="#cloud" transform="translate(1114 105) scale(1.6)"/>
    </g>
    <g opacity=".64">
      <use href="#gull" transform="translate(846 176) rotate(-10) scale(.72)"/>
      <use href="#gull" transform="translate(882 157) rotate(9) scale(.42)"/>
      <use href="#gull" transform="translate(900 180) rotate(-15) scale(.5)"/>
    </g>
    <path fill="url(#ridge)" opacity=".4" d="M0 315L154 414L225 397L332 466L594 434L736 501L920 430L1030 437L1260 319L1331 352L1440 296V900H0Z"/>
    <path fill="url(#ridge)" opacity=".52" d="M0 498L105 456L265 542L374 521L737 720L1036 551L1100 580L1203 512L1256 525L1440 418V900H0Z"/>
    <path fill="#65b9c9" opacity=".48" d="M0 523Q400 773 789 817Q1200 641 1440 555V900H0Z"/>
    <use href="#cloud" transform="translate(-212 578) scale(1.92)"/>
    <use href="#cloud" transform="translate(222 718) scale(1.3)"/>
    <use href="#cloud" transform="translate(920 625) scale(1.69)"/>
    <use href="#cloud" transform="translate(524 791) scale(1.8)"/>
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

