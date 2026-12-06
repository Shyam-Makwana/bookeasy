import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AMENITIES, KINDS, type StayCard as Card } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { SearchBar, StayCard, stayFromParams, stayQuery, type Stay } from '../components/SearchBar';
import { Empty, Skel } from '../components/ui';
import { api } from '../lib/api';
import { plural, range } from '../lib/format';

type Res = { stay: Stay; city: string | null; results: Card[]; total: number; sold_out: number; price_range: [number, number] | null };
const FILTER_KEYS = ['stars', 'kind', 'amenities', 'min_price', 'max_price', 'rating', 'breakfast', 'free_cancel'];
const TOP_AMENITIES = ['wifi', 'parking', 'pool', 'gym', 'spa', 'pets', 'kitchen', 'restaurant', 'accessible', 'ev'] as const;

export default function Search() {
  const [params, setParams] = useSearchParams();
  const stay = stayFromParams(params);
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState({ min: params.get('min_price') ?? '', max: params.get('max_price') ?? '' });
  const qs = params.toString();

  useEffect(() => {
    let live = true;
    setRes(null); setErr(null);
    api<Res>(`/stays?${qs}`).then((r) => live && setRes(r)).catch((e: Error) => live && setErr(e.message));
    document.title = `${params.get('city') || 'All stays'} | BookEasy`;
    return () => { live = false; document.title = 'BookEasy: find a room, book it, done'; };
  }, [qs]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = (k: string) => (params.get(k) ?? '').split(',').filter(Boolean);
  const update = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    setParams(p, { replace: true });
  };
  const toggle = (k: string, v: string) => { const cur = list(k); update(k, (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).join(',') || null); };
  const onSearch = (s: Stay) => {
    const p = new URLSearchParams(stayQuery(s));
    for (const k of [...FILTER_KEYS, 'sort']) if (params.get(k)) p.set(k, params.get(k)!);
    setParams(p);
  };
  const active = FILTER_KEYS.filter((k) => params.get(k)).length;
  const clear = () => { const p = new URLSearchParams(params); FILTER_KEYS.forEach((k) => p.delete(k)); setPrice({ min: '', max: '' }); setParams(p, { replace: true }); };
  const applyPrice = (e: React.FormEvent) => { e.preventDefault(); const p = new URLSearchParams(params); price.min ? p.set('min_price', price.min) : p.delete('min_price'); price.max ? p.set('max_price', price.max) : p.delete('max_price'); setParams(p, { replace: true }); };

  return (
    <div className="wrap page">
      <SearchBar compact initial={stay} onSearch={onSearch} />
      <div className="results">
        <aside className={`filters panel pad${open ? ' open' : ''}`} aria-label="Filters">
          <div className="row between"><h2 className="h3">Filters</h2>{active > 0 && <button className="link" onClick={clear}>Clear all</button>}</div>
          <form className="fgroup" onSubmit={applyPrice}>
            <h3>Price a night{res?.price_range && <span className="muted small"> (${res.price_range[0]} to ${res.price_range[1]})</span>}</h3>
            <div className="price-row">
              <label className="sr-only" htmlFor="pmin">Lowest price</label><input id="pmin" className="input" inputMode="numeric" placeholder="Min" value={price.min} onChange={(e) => setPrice({ ...price, min: e.target.value.replace(/\D/g, '') })} />
              <span className="muted">to</span>
              <label className="sr-only" htmlFor="pmax">Highest price</label><input id="pmax" className="input" inputMode="numeric" placeholder="Max" value={price.max} onChange={(e) => setPrice({ ...price, max: e.target.value.replace(/\D/g, '') })} />
              <button className="btn btn-ghost btn-sm">Go</button>
            </div>
          </form>
          <div className="fgroup">
            <h3>Popular</h3>
            <label className="check"><input type="checkbox" checked={!!params.get('free_cancel')} onChange={(e) => update('free_cancel', e.target.checked ? '1' : null)} />Free cancellation</label>
            <label className="check"><input type="checkbox" checked={!!params.get('breakfast')} onChange={(e) => update('breakfast', e.target.checked ? '1' : null)} />Breakfast available</label>
          </div>
          <div className="fgroup">
            <h3>Star rating</h3>
            <div className="pills">{[5, 4, 3, 2].map((n) => <button key={n} className="pill-btn" aria-pressed={list('stars').includes(String(n))} onClick={() => toggle('stars', String(n))}>{n}<Icon name="star" /></button>)}</div>
          </div>
          <div className="fgroup">
            <h3>Guest rating</h3>
            <div className="pills">{[['', 'Any'], ['3.5', 'Good 3.5+'], ['4', 'Very good 4+'], ['4.5', 'Wonderful 4.5+']].map(([v, l]) => <button key={l} className="pill-btn" aria-pressed={(params.get('rating') ?? '') === v} onClick={() => update('rating', v || null)}>{l}</button>)}</div>
          </div>
          <div className="fgroup">
            <h3>Property type</h3>
            {Object.entries(KINDS).map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={list('kind').includes(k)} onChange={() => toggle('kind', k)} />{l}</label>)}
          </div>
          <div className="fgroup">
            <h3>Amenities</h3>
            {TOP_AMENITIES.map((k) => <label key={k} className="check"><input type="checkbox" checked={list('amenities').includes(k)} onChange={() => toggle('amenities', k)} />{AMENITIES[k]}</label>)}
          </div>
        </aside>

        <section aria-labelledby="res-t" aria-busy={!res}>
          <div className="res-head">
            <div>
              <h1 id="res-t" className="h2" style={{ fontSize: '1.45rem' }}>{res ? `${plural(res.results.length, 'stay')} ${res.city ? `in ${res.city}` : 'everywhere'}` : 'Finding stays'}</h1>
              <p className="muted small">{range(stay.checkin, stay.checkout)}, {plural(stay.guests, 'guest')}, {plural(stay.rooms, 'room')}{res && res.sold_out > 0 ? `. ${plural(res.sold_out, 'more stay is', 'more stays are')} full for these dates.` : ''}</p>
            </div>
            <div className="row">
              <button className="btn btn-ghost btn-sm filter-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="filter" />Filters{active ? ` (${active})` : ''}</button>
              <label className="sr-only" htmlFor="sort">Sort by</label>
              <select id="sort" className="input" style={{ height: 38, width: 'auto' }} value={params.get('sort') ?? 'recommended'} onChange={(e) => update('sort', e.target.value === 'recommended' ? null : e.target.value)}>
                <option value="recommended">Recommended</option><option value="price">Lowest price</option><option value="price_desc">Highest price</option><option value="rating">Best reviewed</option><option value="stars">Most stars</option>
              </select>
            </div>
          </div>
          {err ? <Empty icon="info" title="We could not search right now" text={err} />
            : !res ? <div className="res-list">{Array.from({ length: 4 }, (_, i) => <div key={i} className="panel"><Skel h={190} r={14} /></div>)}</div>
            : res.results.length === 0 ? (
              <div className="panel"><Empty title={res.total ? 'No stays match these filters' : 'No rooms for these dates'} text={res.total ? 'Try removing a filter or widening the price range.' : 'Try other dates, fewer rooms, or another city.'}>
                {res.total ? <button className="btn btn-ghost" onClick={clear}>Clear filters</button> : null}
              </Empty></div>
            ) : <div className="res-list">{res.results.map((h) => <StayCard key={h.id} h={h} stay={res.stay} row />)}</div>}
        </section>
      </div>
    </div>
  );
}
