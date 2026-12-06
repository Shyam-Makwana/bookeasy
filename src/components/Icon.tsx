const P = {
  home: <><path d="m3 11 9-7 9 7" /><path d="M5 10v10h14V10" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  bed: <><path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.6" /></>,
  bath: <><path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3ZM6 12V6a2 2 0 0 1 3.5-1.3" /><path d="M7 19l-1 2M17 19l1 2" /></>,
  size: <><path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6" /></>,
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />,
  heart: <path d="M12 20s-7.5-4.6-9.2-9.3C1.7 7.5 3.8 4.5 7 4.5c2 0 3.3 1.1 5 3 1.7-1.9 3-3 5-3 3.2 0 5.3 3 4.2 6.2C19.5 15.4 12 20 12 20Z" />,
  bell: <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8Z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M16 7l3 3M14 9l2 2" /></>,
  suitcase: <><rect x="3.5" y="7" width="17" height="13" rx="2" /><path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M3.5 12h17" /></>,
  building: <><path d="M5 21V4.5A1.5 1.5 0 0 1 6.5 3h7A1.5 1.5 0 0 1 15 4.5V21M15 9h3.5A1.5 1.5 0 0 1 20 10.5V21M3 21h18" /><path d="M8.5 7h3M8.5 11h3M8.5 15h3" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  chat: <path d="M20 15a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9Z" />,
  tag: <><path d="M3 12V4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-9 9-9-9Z" /><circle cx="8" cy="8" r="1.5" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></>,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  check: <path d="m5 12 5 5L20 7" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="M19 12H5M11 18l-6-6 6-6" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />,
  logout: <><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5h.01" /></>,
  print: <><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4Z" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>,
  filter: <path d="M4 5h16M7 12h10M10 19h4" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  wifi: <><path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><path d="M12 19.5h.01" /></>,
  coffee: <><path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8ZM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2v3M12 2v3" /></>,
  car: <><path d="M5 17v2M19 17v2M3 13l2-6h14l2 6v4H3v-4ZM3 13h18" /><circle cx="7.5" cy="15" r=".5" /><circle cx="16.5" cy="15" r=".5" /></>,
  pool: <><path d="M3 18c2 0 2-1.5 4.5-1.5S10 18 12 18s2.5-1.5 4.5-1.5S19 18 21 18M8 15V5a2 2 0 0 1 4 0M16 15V5a2 2 0 0 0-4 0M8 9h8M8 12.5h8" /></>,
  gym: <path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12" />,
  spa: <path d="M12 21c-4.5 0-8-3-8-8 3 0 6 1.5 8 4.5 2-3 5-4.5 8-4.5 0 5-3.5 8-8 8ZM12 13.5C10 11 10 7 12 3c2 4 2 8 0 10.5Z" />,
  food: <path d="M7 3v8a2 2 0 0 0 2 2v8M7 3v5M11 3v8a2 2 0 0 1-2 2M17 21V3c-2 1.5-3 4-3 8h3" />,
  glass: <path d="M6 3h12l-1 6a5 5 0 0 1-10 0L6 3ZM12 14v7M8 21h8" />,
  snow: <path d="M12 2v20M4 7l16 10M20 7 4 17" />,
  paw: <><circle cx="7" cy="9" r="1.8" /><circle cx="12" cy="6.5" r="1.8" /><circle cx="17" cy="9" r="1.8" /><path d="M8 17c0-2.5 2-4.5 4-4.5s4 2 4 4.5c0 1.5-1.2 2.5-2.5 2.5h-3C9.2 19.5 8 18.5 8 17Z" /></>,
  kitchen: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 10h16M8 6.5h.01M8 13.5v3" /></>,
  desk: <path d="M3 9h18M5 9v11M19 9v11M9 9v5h6V9M10 5h4" />,
  access: <><circle cx="12" cy="4.5" r="1.8" /><path d="M6 8.5l6 1 6-1M12 9.5v4l-3 7M12 13.5l3 7" /></>,
  laundry: <><rect x="4" y="3" width="16" height="18" rx="2" /><circle cx="12" cy="13" r="4.5" /><path d="M7.5 6.5h.01M10.5 6.5h.01" /></>,
  bus: <><rect x="4" y="3" width="16" height="14" rx="2" /><path d="M4 11h16M7 17v3M17 17v3M8 14h.01M16 14h.01" /></>,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  tv: <><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6" /></>,
  flag: <><path d="M4 21V4" /><path d="M4 4h12l-2 4 2 4H4" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  send: <><path d="M4 12h15" /><path d="m13 6 6 6-6 6" /></>,
} as const;

export type IconName = keyof typeof P;

export function Icon({ name, title }: { name: IconName; title?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      {P[name]}
    </svg>
  );
}

export const AMENITY_ICON: Record<string, IconName> = {
  wifi: 'wifi', breakfast: 'coffee', parking: 'car', pool: 'pool', gym: 'gym', spa: 'spa', restaurant: 'food', bar: 'glass', ac: 'snow', pets: 'paw',
  kitchen: 'kitchen', workspace: 'desk', accessible: 'access', laundry: 'laundry', shuttle: 'bus', ev: 'bolt', tv: 'tv',
};

// A hotel key fob: the tag holds a doorway, with a small spark for the "easy".
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="logo">
      <defs>
        <linearGradient id="be-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--logo-a)" />
          <stop offset="1" stopColor="var(--logo-b)" />
        </linearGradient>
      </defs>
      <path d="M9 2.5h14a4.5 4.5 0 0 1 4.5 4.5v15.2a3 3 0 0 1-1.5 2.6l-8.5 4.9a3 3 0 0 1-3 0L6 24.8a3 3 0 0 1-1.5-2.6V7A4.5 4.5 0 0 1 9 2.5Z" fill="url(#be-g)" />
      <circle cx="16" cy="7.6" r="1.9" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.4" />
      <path d="M11.2 23.5v-6.3a4.8 4.8 0 0 1 9.6 0v6.3" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M14.2 23.5v-3.8a1.8 1.8 0 0 1 3.6 0v3.8" fill="#fff" fillOpacity=".9" />
      <path d="M24.6 4.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z" fill="var(--logo-spark)" />
    </svg>
  );
}
