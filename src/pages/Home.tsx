import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { Role, StayCard as Card } from '../../shared/schema';
import { Cover, Street } from '../components/Facade';
import { Icon, type IconName } from '../components/Icon';
import { recent, SearchBar, StayCard, stayQuery, type Stay } from '../components/SearchBar';
import { Button, FormError, Skel } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { plural } from '../lib/format';
import { homeFor, useData, useSession } from '../lib/session';

type Featured = { weekend: Stay; top: Card[]; deals: Card[]; promo: { code: string; description: string } | null };
type City = { city: string; state: string; stays: number; look: number };

const TRY: { role: Role; icon: IconName; title: string; text: string }[] = [
  { role: 'guest', icon: 'suitcase', title: 'Traveler', text: 'Maya has a Chicago trip in 2 days, a stay to review and a few saved hotels. Book, change or cancel.' },
  { role: 'owner', icon: 'key', title: 'Hotel owner', text: 'Daniel runs three hotels in Indiana. Guests arrive today, one listing waits for review, messages need answers.' },
  { role: 'admin', icon: 'shield', title: 'Admin', text: 'Riya approves new listings, looks after bookings and users, runs promo codes and reads the audit log.' },
];

function SkelCards() {
  return <div className="cards">{Array.from({ length: 4 }, (_, i) => <div key={i} className="card"><Skel h={180} r={0} /><div className="card-body"><Skel h={18} w="70%" /><Skel h={14} w="40%" /><Skel h={20} w="30%" /></div></div>)}</div>;
}

export default function Home() {
  const { user, demo, toast } = useSession();
  const nav = useNavigate();
  const { hash } = useLocation();
  const { data } = useData<Featured>('/featured');
  const { data: cities } = useData<City[]>('/cities');
  const [busy, setBusy] = useState<Role | null>(null);
  const [seen] = useState(recent.get);
  useEffect(() => { if (hash) setTimeout(() => document.querySelector(hash)?.scrollIntoView(), 50); }, [hash, data]);

  const tryAs = async (role: Role) => {
    setBusy(role);
    try { const u = await demo(role); toast(`Signed in as ${u.first_name}`); nav(homeFor(u)); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(null); }
  };

  return (
    <>
      <section className="hero" aria-labelledby="hero-t">
        <div className="wrap">
          <h1 id="hero-t">Find a room. Book it. Done.</h1>
          <p className="hero-sub">Real availability for every night, the full price before you pay, and free cancellation on most stays. Change dates or message the hotel from your trip page.</p>
          <SearchBar />
          {cities && (
            <div className="chips" aria-label="Popular cities">
              {cities.slice(0, 6).map((c) => <Link key={c.city} className="chip" to={`/search?city=${encodeURIComponent(c.city)}`}><Icon name="pin" />{c.city}</Link>)}
            </div>
          )}
        </div>
        <div className="street-wrap"><div className="wrap"><Street /></div><div className="hero-ground" /></div>
      </section>

      <div className="wrap">
        {!user && (
          <section className="sec" id="try" aria-labelledby="try-t">
            <div className="sec-head"><div><h2 id="try-t">Try it as someone else</h2><p className="muted">One click signs you in to a demo account with real looking data. It resets every night.</p></div></div>
            <div className="try">
              {TRY.map((t) => (
                <button key={t.role} className="try-card" onClick={() => tryAs(t.role)} disabled={!!busy}>
                  <span className="who-ic"><Icon name={t.icon} /></span>
                  <strong>{t.title}</strong>
                  <p>{t.text}</p>
                  <span className="go">{busy === t.role ? 'Signing in' : `Try as ${t.title.toLowerCase()}`}<Icon name="chevron" /></span>
                </button>
              ))}
            </div>
          </section>
        )}
        {user && <section className="sec" id="try" aria-labelledby="try-t">
          <div className="sec-head"><div><h2 id="try-t">Switch demo role</h2><p className="muted">You are signed in as {user.first_name}. Pick another role to see the other side.</p></div></div>
          <div className="try">{TRY.map((t) => <button key={t.role} className="try-card" onClick={() => tryAs(t.role)} disabled={!!busy || user.role === t.role}><span className="who-ic"><Icon name={t.icon} /></span><strong>{t.title}</strong><span className="go">{user.role === t.role ? 'Current role' : busy === t.role ? 'Switching' : `Switch to ${t.title.toLowerCase()}`}</span></button>)}</div>
        </section>}

        {seen.length > 0 && (
          <section className="sec" aria-labelledby="seen-t">
            <div className="sec-head"><h2 id="seen-t">Recently viewed</h2></div>
            <div className="cities">{seen.slice(0, 4).map((h) => (
              <Link key={h.id} to={`/stays/${h.id}`} className="city"><Cover photo={h.photo} look={h.look} id={h.id} name={h.name} /><span className="city-t"><strong>{h.name}</strong><span>{h.city}</span></span></Link>
            ))}</div>
          </section>
        )}

        <section className="sec" aria-labelledby="cities-t">
          <div className="sec-head"><div><h2 id="cities-t">Popular destinations</h2><p className="muted">Hand picked stays in eight cities.</p></div><Link to="/search" className="btn btn-ghost btn-sm">See all stays</Link></div>
          <div className="cities">
            {(cities ?? Array.from({ length: 8 }, () => null)).slice(0, 8).map((c, i) => c ? (
              <Link key={c.city} to={`/search?city=${encodeURIComponent(c.city)}`} className="city"><Cover photo={null} look={c.look + i} id={c.city} name={c.city} /><span className="city-t"><strong>{c.city}, {c.state}</strong><span>{plural(c.stays, 'stay')}</span></span></Link>
            ) : <div key={i} className="city"><Skel h={140} r={0} /></div>)}
          </div>
        </section>

        <section className="sec" aria-labelledby="top-t">
          <div className="sec-head"><div><h2 id="top-t">Loved by guests</h2><p className="muted">The best reviewed stays right now.</p></div></div>
          {data ? <div className="cards">{data.top.slice(0, 4).map((h) => <StayCard key={h.id} h={h} />)}</div> : <SkelCards />}
        </section>

        {data?.promo && (
          <section className="sec promo" aria-label="Current offer">
            <div><h2>{data.promo.description}</h2><p>Add the code on the booking page. Applies to the room price before tax.</p></div>
            <span className="promo-code">{data.promo.code}</span>
          </section>
        )}

        <section className="sec" id="deals" aria-labelledby="deals-t">
          <div className="sec-head"><div><h2 id="deals-t">Weekend deals</h2><p className="muted">Lowest prices for this coming Friday and Saturday.</p></div>
            {data && <Link className="btn btn-ghost btn-sm" to={`/search?${stayQuery({ ...data.weekend })}&sort=price`}>See more deals</Link>}</div>
          {data ? <div className="cards">{data.deals.map((h) => <StayCard key={h.id} h={h} stay={data.weekend} />)}</div> : <SkelCards />}
        </section>

        <section className="sec" aria-labelledby="why-t">
          <h2 id="why-t" className="sr-only">Why book here</h2>
          <div className="why">
            <div className="why-i"><span className="why-ic"><Icon name="calendar" /></span><h3>Real availability</h3><p>Rooms are counted night by night, so what you see is what you can book. No last minute surprises.</p></div>
            <div className="why-i"><span className="why-ic"><Icon name="receipt" /></span><h3>The whole price up front</h3><p>Nightly rate, weekend pricing, fees and tax are on screen before you book. The total does not change at checkout.</p></div>
            <div className="why-i"><span className="why-ic"><Icon name="chat" /></span><h3>Talk to the hotel</h3><p>Every booking has a message thread with the front desk for early check in, a crib or late arrival.</p></div>
          </div>
        </section>

        <section className="sec">
          <Newsletter />
        </section>
      </div>
    </>
  );
}

function Newsletter() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await api('/subscribe', { email }); setDone(true); }
    catch (x) { setErr((x as ApiError).fields?.email ?? (x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <div className="news">
      <div><h2>Get weekend deals by email</h2><p className="muted" style={{ marginTop: 6 }}>One short email a month with new stays and the best prices. Unsubscribe any time.</p></div>
      {done ? <div className="alert alert-ok" role="status"><Icon name="check" /><span>You are on the list. Check your inbox for a welcome note.</span></div> : (
        <form onSubmit={submit} noValidate>
          <label htmlFor="news-e" className="sr-only">Email</label>
          <input id="news-e" className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <Button busy={busy}>Subscribe</Button>
          {err && <div style={{ flexBasis: '100%' }}><FormError msg={err} /></div>}
        </form>
      )}
    </div>
  );
}
