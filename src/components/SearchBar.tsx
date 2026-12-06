import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { addDays, LIMITS, POLICIES, todayISO, freeUntil, type StayCard as Card } from '../../shared/schema';
import { api } from '../lib/api';
import { money, money0, plural } from '../lib/format';
import { useSession } from '../lib/session';
import { Cover } from './Facade';
import { Icon } from './Icon';
import { Rating, Stars, Stepper } from './ui';

export type Stay = { city?: string; checkin: string; checkout: string; rooms: number; guests: number };
export const defaultStay = (): Stay => ({ checkin: todayISO(1), checkout: todayISO(3), rooms: 1, guests: 2 });
export const stayQuery = (s: Stay) => new URLSearchParams({ ...(s.city ? { city: s.city } : {}), checkin: s.checkin, checkout: s.checkout, rooms: String(s.rooms), guests: String(s.guests) }).toString();
export const stayFromParams = (p: URLSearchParams): Stay => {
  const d = defaultStay();
  return { city: p.get('city') ?? '', checkin: p.get('checkin') || d.checkin, checkout: p.get('checkout') || d.checkout, rooms: Number(p.get('rooms')) || 1, guests: Number(p.get('guests')) || 2 };
};

let citiesCache: { city: string; state: string; stays: number }[] | null = null;

export function SearchBar({ initial, compact, onSearch }: { initial?: Stay; compact?: boolean; onSearch?: (s: Stay) => void }) {
  const nav = useNavigate();
  const [s, setS] = useState<Stay>(initial ?? { ...defaultStay(), city: '' });
  const [cities, setCities] = useState(citiesCache ?? []);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!citiesCache) api<typeof cities>('/cities').then((c) => { citiesCache = c; setCities(c); }).catch(() => {}); }, []);
  useEffect(() => { if (initial) setS(initial); }, [initial?.city, initial?.checkin, initial?.checkout, initial?.rooms, initial?.guests]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !pop.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const set = (k: keyof Stay, v: string | number) => setS((p) => {
    const n = { ...p, [k]: v };
    if (k === 'checkin' && n.checkout <= n.checkin) n.checkout = addDays(n.checkin, 1);
    if (k === 'rooms' && n.guests < n.rooms) n.guests = n.rooms;
    return n;
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (s.checkout <= s.checkin) return setErr('Check out must be after check in');
    setErr(null);
    const city = (s.city ?? '').split(',')[0].trim();
    const next = { ...s, city };
    if (onSearch) onSearch(next); else nav(`/search?${stayQuery(next)}`);
  };

  return (
    <form className={`search${compact ? ' compact' : ''}`} onSubmit={submit} role="search" aria-label="Search stays">
      <label className="sf sf-where">
        <span className="sf-l"><Icon name="pin" />Where to</span>
        <input className="sf-in" list="be-cities" placeholder="City, like Chicago" value={s.city ?? ''} onChange={(e) => set('city', e.target.value)} autoComplete="off" />
        <datalist id="be-cities">{cities.map((c) => <option key={c.city} value={`${c.city}, ${c.state}`}>{plural(c.stays, 'stay')}</option>)}</datalist>
      </label>
      <label className="sf">
        <span className="sf-l"><Icon name="calendar" />Check in</span>
        <input className="sf-in" type="date" min={todayISO()} max={todayISO(LIMITS.maxDaysAhead)} value={s.checkin} onChange={(e) => e.target.value && set('checkin', e.target.value)} required />
      </label>
      <label className="sf">
        <span className="sf-l"><Icon name="calendar" />Check out</span>
        <input className="sf-in" type="date" min={addDays(s.checkin, 1)} max={addDays(s.checkin, LIMITS.maxNights)} value={s.checkout} onChange={(e) => e.target.value && set('checkout', e.target.value)} required aria-invalid={!!err} />
      </label>
      <div className="sf sf-who" ref={pop}>
        <span className="sf-l" id="who-l"><Icon name="users" />Guests</span>
        <button type="button" className="sf-in sf-btn" aria-expanded={open} aria-labelledby="who-l who-v" onClick={() => setOpen((o) => !o)}>
          <span id="who-v">{plural(s.guests, 'guest')}, {plural(s.rooms, 'room')}</span><Icon name="down" />
        </button>
        {open && (
          <div className="pop" role="dialog" aria-label="Guests and rooms">
            <Stepper id="st-g" label="Guests" value={s.guests} min={1} max={s.rooms * 6} onChange={(n) => set('guests', n)} />
            <Stepper id="st-r" label="Rooms" value={s.rooms} min={1} max={LIMITS.maxRooms} onChange={(n) => set('rooms', n)} />
            <button type="button" className="btn btn-ghost btn-sm btn-block" onClick={() => setOpen(false)}>Done</button>
          </div>
        )}
      </div>
      <button className="btn btn-primary search-go"><Icon name="search" /><span>Search</span></button>
      {err && <p className="err search-err" role="alert">{err}</p>}
    </form>
  );
}

export function SaveButton({ id, saved, onChange }: { id: string; saved?: boolean; onChange?: (v: boolean) => void }) {
  const { user, toast } = useSession();
  const nav = useNavigate();
  const [on, setOn] = useState(!!saved);
  useEffect(() => setOn(!!saved), [saved]);
  const toggle = async (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!user) return nav(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    const next = !on;
    setOn(next);
    try { await api(`/me/saved/${id}`, undefined, next ? 'PUT' : 'DELETE'); toast(next ? 'Saved to your list' : 'Removed from your list'); onChange?.(next); }
    catch { setOn(!next); toast('That did not save. Try again.'); }
  };
  return <button className={`save${on ? ' on' : ''}`} onClick={toggle} aria-pressed={on} aria-label={on ? 'Remove from saved' : 'Save this stay'}><Icon name="heart" /></button>;
}

export function StayCard({ h, stay, row }: { h: Card; stay?: Stay; row?: boolean }) {
  const q = stay ? `?${stayQuery(stay)}` : '';
  const nights = stay ? Math.max(1, Math.round((Date.parse(stay.checkout) - Date.parse(stay.checkin)) / 86400_000)) : 0;
  const free = stay && todayISO() < freeUntil(h.policy, stay.checkin);
  return (
    <article className={`card${row ? ' card-row' : ''}`}>
      <Link to={`/stays/${h.id}${q}`} className="card-link" aria-label={`${h.name}, ${h.city}`} />
      <div className="card-media"><Cover photo={h.photo} look={h.look} id={h.id} name={h.name} /><SaveButton id={h.id} saved={h.saved} /></div>
      <div className="card-body">
        <div className="card-top">
          <h3 className="card-t">{h.name}</h3>
          <Stars n={h.stars} />
        </div>
        <p className="card-where"><Icon name="pin" />{h.neighborhood ? `${h.neighborhood}, ` : ''}{h.city}</p>
        <Rating rating={h.rating} reviews={h.reviews} compact={!row} />
        {row && (
          <ul className="card-perks">
            {free && <li className="ok"><Icon name="check" />Free cancellation{POLICIES[h.policy].days > 1 ? ` until ${POLICIES[h.policy].days} days before` : ''}</li>}
            {h.breakfast && <li className="ok"><Icon name="coffee" />Breakfast option</li>}
            {h.rooms_left !== null && h.rooms_left > 0 && h.rooms_left <= 3 && <li className="warn">Only {plural(h.rooms_left, 'room')} left at this price</li>}
          </ul>
        )}
        <div className="card-price">
          {h.from_cents !== null ? (
            <>
              <span><strong className="num">{money0(h.from_cents)}</strong> <span className="muted">a night</span></span>
              {row && h.total_cents !== null && <span className="muted small num">{money(h.total_cents)} total for {plural(nights, 'night')}, taxes included</span>}
            </>
          ) : <span className="muted">No rooms for these dates</span>}
        </div>
      </div>
    </article>
  );
}

// Last stays a visitor opened, kept in this browser only.
const KEY = 'be-recent';
export const recent = {
  get: (): { id: string; name: string; city: string; look: number; photo: string | null }[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } },
  add: (h: { id: string; name: string; city: string; look: number; photo: string | null }) => {
    try { localStorage.setItem(KEY, JSON.stringify([h, ...recent.get().filter((x) => x.id !== h.id)].slice(0, 6))); } catch { /* private mode */ }
  },
};
