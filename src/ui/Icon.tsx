const paths = {
  logo: 'm2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  select: 'm5 3 13 11-6 .6-2.7 5.4L5 3Z',
  hand: 'M8 12V6a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v7-5a2 2 0 0 1 4 0v8a7 7 0 0 1-7 7h-1a6 6 0 0 1-4.8-2.4L4 14a2 2 0 0 1 3-2.5L8 13',
  compass: 'm17.5 6.5-3 8-8 3 3-8 8-3Z',
  tools: 'M4 4h16v16H4zM9 4v16M12 8h5m-5 4h5m-5 4h3',
  close: 'm6 6 12 12M18 6 6 18',
  fullscreen: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  road: 'M7 3 4 21M17 3l3 18M12 3v3m0 3v3m0 3v3m0 2v1',
  bridge: 'M2 10h20M2 14h20M5 6v8m14-8v8M5 8l7 3 7-3M6 14v5m12-5v5M2 21c2-3 4 2 6 0s4 2 6 0 4 2 8 0',
  home: 'm3 11 9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  row: 'm2 10 5-5 5 5m0 0 5-5 5 5M3 9v10h18V9M7 14v5m10-5v5',
  shop: 'M4 10v10h16V10m-17 0 2-6h14l2 6m-18 0c0 3 3 3 4 1 1 2 4 2 5 0 1 2 4 2 5 0 1 2 4 2 4-1M9 20v-4h6v4',
  school: 'M3 10h18L12 4l-9 6Zm2 0v9m5-9v9m4-9v9m5-9v9M3 20h18',
  park: 'M12 20v-6m-5 0c-4 0-4-5-1-6 0-3 3-5 6-3 3-2 6 0 6 3 3 1 3 6-1 6H7ZM5 20h14',
  demolish: 'M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6',
  undo: 'M8 5 3 10l5 5m-5-5h11a5 5 0 0 1 0 10h-4',
  redo: 'm16 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h4',
  rotate: 'M20 10a8 8 0 1 0-1 7m1-13v6h-6',
  minus: 'M5 12h14',
  plus: 'M5 12h14m-7-7v14',
  fit: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M8 12h8m-4-4v8',
  money: 'M6 5c0-2 12-2 12 0S6 7 6 5Zm0 0v5c0 2 12 2 12 0V5m-12 5v5c0 2 12 2 12 0v-5m-12 5v4c0 2 12 2 12 0v-4',
  people: 'M13 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM3 20v-2c0-5 14-5 14 0v2M16 4a3 3 0 0 1 0 6m2 4c2 1 3 2 3 4v2',
  calendar: 'M5 6h14v14H5zM5 10h14M9 4v4m6-4v4m-6 6h2m3 0h2',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  check: 'm5 12 4 4 10-10',
  lock: 'M6 10h12v10H6zM9 10V7a3 3 0 0 1 6 0v3',
  info: 'M12 11v5m0-8v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  river: 'M3 7c3-4 6 4 9 0s6 4 9 0M3 12c3-4 6 4 9 0s6 4 9 0M3 17c3-4 6 4 9 0s6 4 9 0',
} as const;

export type IconName = keyof typeof paths;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
