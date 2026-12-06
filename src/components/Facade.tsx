// Flat hotel front drawings, one per listing. `look` picks the building and its colors; the id varies the lit windows.
const PALETTES = [
  { wall: '#C4664A', trim: '#F3E6D6', door: '#2E44C4', roof: '#7A3424' },
  { wall: '#3E4C7A', trim: '#E8ECF8', door: '#E0A33A', roof: '#232B4C' },
  { wall: '#E9E3D6', trim: '#2F3A5C', door: '#0F8077', roof: '#8B98B8' },
  { wall: '#5C7F6A', trim: '#F2EFE3', door: '#B9473C', roof: '#33503F' },
  { wall: '#E6B655', trim: '#FFF8E6', door: '#2E44C4', roof: '#A0712A' },
  { wall: '#7B5A87', trim: '#F4ECF6', door: '#F0B44C', roof: '#4C3555' },
  { wall: '#2F7F86', trim: '#E9F6F5', door: '#F2C14E', roof: '#1D5257' },
  { wall: '#D9A3A0', trim: '#FFF4F1', door: '#3E4C7A', roof: '#9B5D5A' },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h >>> 0) % 1000) / 1000; };
}

type B = { w: number; h: number; body: React.ReactNode };

function building(style: number, p: (typeof PALETTES)[number], r: () => number): B {
  const lit = '#FFD98A', dark = 'rgba(21,26,54,.55)';
  const win = (x: number, y: number, w: number, h: number, k: string) => <rect key={k} x={x} y={y} width={w} height={h} rx={1.5} fill={r() > 0.62 ? lit : dark} stroke={p.trim} strokeWidth={2} />;
  if (style === 0) { // townhouse with a gable
    const w = 120, h = 150, out: React.ReactNode[] = [];
    for (let f = 0; f < 3; f++) for (let c = 0; c < 3; c++) out.push(win(18 + c * 32, 38 + f * 30, 20, 20, `${f}${c}`));
    return { w, h, body: <><path d={`M0 30 L${w / 2} 0 L${w} 30Z`} fill={p.roof} /><rect y={28} width={w} height={h - 28} fill={p.wall} />{out}<rect x={48} y={h - 34} width={24} height={34} rx={12} fill={p.door} /><rect x={36} y={h - 40} width={48} height={6} fill={p.trim} /></> };
  }
  if (style === 1) { // tower
    const w = 96, h = 196, out: React.ReactNode[] = [];
    for (let f = 0; f < 8; f++) for (let c = 0; c < 3; c++) out.push(win(14 + c * 26, 22 + f * 19, 16, 11, `${f}${c}`));
    return { w, h, body: <><rect x={30} y={0} width={36} height={10} fill={p.roof} /><rect y={8} width={w} height={h - 8} fill={p.wall} />{out}<rect x={34} y={h - 22} width={28} height={22} fill={p.door} /></> };
  }
  if (style === 2) { // low modern block with balconies
    const w = 170, h = 112, out: React.ReactNode[] = [];
    for (let f = 0; f < 3; f++) for (let c = 0; c < 5; c++) { out.push(win(12 + c * 31, 12 + f * 28, 22, 16, `${f}${c}`)); out.push(<rect key={`b${f}${c}`} x={9 + c * 31} y={28 + f * 28} width={28} height={3} fill={p.trim} />); }
    return { w, h, body: <><rect width={w} height={h} fill={p.wall} />{out}<rect x={70} y={h - 22} width={30} height={22} fill={p.door} /><rect x={60} y={h - 27} width={50} height={5} fill={p.roof} /></> };
  }
  // lodge with a wide pitched roof and an awning
  const w = 160, h = 120, out: React.ReactNode[] = [];
  for (let c = 0; c < 4; c++) { out.push(win(16 + c * 36, 50, 20, 18, `u${c}`)); if (c !== 1 && c !== 2) out.push(win(16 + c * 36, 84, 20, 18, `d${c}`)); }
  return { w, h, body: <><path d={`M-6 42 L${w / 2} 6 L${w + 6} 42Z`} fill={p.roof} /><rect y={40} width={w} height={h - 40} fill={p.wall} />{out}<rect x={62} y={h - 30} width={36} height={30} fill={p.door} /><path d={`M54 ${h - 34} h52 l-6 8 h-40Z`} fill={p.trim} /></> };
}

export function Facade({ look, seed, label }: { look: number; seed: string; label?: string }) {
  const r = hash(seed);
  const p = PALETTES[look % 8];
  const b = building(look % 4, p, r);
  const x = (320 - b.w) / 2, y = 200 - 24 - b.h;
  return (
    <svg className="facade" viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect width="320" height="200" fill="var(--sky)" />
      <circle cx={40 + r() * 240} cy={30 + r() * 20} r="14" fill="var(--sun)" />
      <rect y="176" width="320" height="24" fill="var(--ground)" />
      <g transform={`translate(${x} ${y})`}>{b.body}</g>
      <circle cx={x - 18} cy={162} r={14} fill="var(--tree)" /><rect x={x - 19.5} y={166} width={3} height={12} fill="var(--trunk)" />
      <circle cx={x + b.w + 18} cy={166} r={10} fill="var(--tree)" /><rect x={x + b.w + 16.5} y={168} width={3} height={10} fill="var(--trunk)" />
    </svg>
  );
}

// The hero street: a row of hotel fronts standing on one pavement.
export function Street() {
  const row = [[4, 'a'], [9, 'b'], [2, 'c'], [7, 'd'], [12, 'e'], [3, 'f'], [5, 'g'], [14, 'h']] as const;
  let x = 0;
  const items = row.map(([look, seed]) => {
    const b = building(look % 4, PALETTES[look % 8], hash(seed));
    const g = <g key={seed} transform={`translate(${x} ${200 - b.h})`}>{b.body}</g>;
    x += b.w + 14;
    return g;
  });
  return (
    <svg className="street" viewBox={`0 0 ${x} 214`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {items}
      <rect y="200" width={x} height="14" fill="var(--ground)" />
    </svg>
  );
}

export function Cover({ photo, look, id, name, className = 'cover' }: { photo: string | null; look: number; id: string; name: string; className?: string }) {
  return (
    <div className={className}>
      {photo ? <img src={`/api/photos/${photo}`} alt={name} loading="lazy" /> : <Facade look={look} seed={id} label={`Drawing of ${name}`} />}
    </div>
  );
}
