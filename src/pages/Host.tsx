import { useState } from 'react';
import { Link } from 'react-router';
import { KINDS, type Booking, type Kind } from '../../shared/schema';
import { Cover } from '../components/Facade';
import { Icon } from '../components/Icon';
import { Badge, Bars, Button, Empty, LoadError, PageHead, PageSkel, Stars, Stat, Tabs } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { dayShort, money, money0, monthShort, plural, stamp } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

const OWNER = ['owner', 'admin'] as const;
type Overview = {
  hotels: { id: string; name: string; status: string; look: number; rooms: number; photo: string | null; rating: number | null }[];
  occupancy: { id: string; name: string; rooms: number; days: { night: string; booked: number }[] }[];
  month_cents: number; upcoming_cents: number; upcoming: number; arrivals: Booking[]; departures: Booking[]; in_house: number; unread: number; months: { month: string; cents: number }[];
};

function GuestRow({ b, note }: { b: Booking; note: string }) {
  return (
    <Link to={`/host/bookings/${b.id}`} className="lrow">
      <span className="avatar" aria-hidden="true">{b.guest_name.slice(0, 1)}</span>
      <span><span className="lrow-t block">{b.guest_name}</span><span className="lrow-s">{b.hotel_name}, {b.rooms} x {b.room_name.toLowerCase()}</span></span>
      <span className="lrow-end"><Badge status={b.status} /><span className="lrow-s">{note}</span></span>
    </Link>
  );
}

export function HostOverview() {
  const user = useRequire([...OWNER]);
  const { data: d, error, reload } = useData<Overview>(user ? '/host/overview' : null);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!d) return <PageSkel />;
  if (!d.hotels.length) return (
    <div className="wrap page"><PageHead title="Hosting" />
      <div className="panel"><Empty icon="building" title="List your first hotel" text="Add your hotel, its rooms and photos. Our team reviews it, usually within a day, and then guests can book."><Link to="/host/listings/new" className="btn btn-primary"><Icon name="plus" />Add a listing</Link></Empty></div>
    </div>
  );
  return (
    <div className="wrap page">
      <PageHead title="Hosting" sub="Today at your hotels, the next two weeks, and what you earned.">
        <Link to="/host/listings/new" className="btn btn-ghost"><Icon name="plus" />Add a listing</Link>
      </PageHead>
      <div className="stats">
        <Stat icon="key" label="Guests in house" value={d.in_house} sub={`${plural(d.arrivals.length, 'arrival')} today`} />
        <Stat icon="calendar" label="Upcoming bookings" value={d.upcoming} sub={`${money0(d.upcoming_cents)} on the books`} />
        <Stat icon="receipt" label="Earned this month" value={money0(d.month_cents)} sub="After guest service fees" />
        <Stat icon="chat" label="Unread messages" value={d.unread} sub={d.unread ? <Link to="/host/bookings?tab=upcoming">Open bookings</Link> : 'All answered'} />
      </div>

      <div className="split" style={{ marginTop: 24 }}>
        <section className="panel" aria-labelledby="arr-t">
          <div className="pad" style={{ paddingBottom: 6 }}><h2 id="arr-t" className="h3">Arriving today</h2></div>
          {d.arrivals.length ? <div className="list-rows">{d.arrivals.map((b) => <GuestRow key={b.id} b={b} note={b.status === 'checked_in' ? 'Checked in' : `${plural(b.nights, 'night')}`} />)}</div>
            : <p className="pad muted" style={{ paddingTop: 0 }}>No arrivals today.</p>}
        </section>
        <section className="panel" aria-labelledby="dep-t">
          <div className="pad" style={{ paddingBottom: 6 }}><h2 id="dep-t" className="h3">Leaving today</h2></div>
          {d.departures.length ? <div className="list-rows">{d.departures.map((b) => <GuestRow key={b.id} b={b} note={`Since ${dayShort(b.checkin)}`} />)}</div>
            : <p className="pad muted" style={{ paddingTop: 0 }}>No departures today.</p>}
        </section>
      </div>

      {d.occupancy.length > 0 && (
        <section className="panel pad stack" style={{ marginTop: 24 }} aria-labelledby="occ-t">
          <div className="row between"><div><h2 id="occ-t" className="h3">Rooms booked, next 14 nights</h2><p className="muted small">{dayShort(d.occupancy[0].days[0].night)} to {dayShort(d.occupancy[0].days[13].night)}</p></div><span className="occ-legend"><i style={{ background: 'var(--sunk)' }} />Empty<i style={{ background: 'var(--teal)' }} />Full</span></div>
          <div className="occ">
            <div className="occ-row" aria-hidden="true"><span /><div className="occ-cells">{d.occupancy[0].days.map((x) => <span key={x.night} className="occ-days">{new Date(x.night + 'T00:00:00Z').getUTCDate()}</span>)}</div></div>
            {d.occupancy.map((h) => (
              <div key={h.id} className="occ-row">
                <span className="truncate" title={h.name}>{h.name}</span>
                <div className="occ-cells">{h.days.map((x) => {
                  const pct = h.rooms ? Math.min(100, Math.round((x.booked / h.rooms) * 100)) : 0;
                  return <div key={x.night} className="occ-cell" style={{ '--fill': `${pct ? 20 + pct * 0.8 : 0}%` } as React.CSSProperties} title={`${dayShort(x.night)}: ${x.booked} of ${h.rooms} rooms booked`}><span className="sr-only">{dayShort(x.night)}: {pct}% booked</span></div>;
                })}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="split wide-l" style={{ marginTop: 24 }}>
        <section className="panel pad stack" aria-labelledby="earn-t"><h2 id="earn-t" className="h3">Earnings by month of stay</h2>
          <Bars label="Earnings by month" format={money} data={d.months.map((m) => ({ key: m.month, label: monthShort(m.month), value: m.cents }))} /></section>
        <section className="panel" aria-labelledby="hl-t">
          <div className="pad row between" style={{ paddingBottom: 6 }}><h2 id="hl-t" className="h3">Your listings</h2><Link to="/host/listings" className="small">Manage</Link></div>
          <div className="list-rows">{d.hotels.map((h) => (
            <Link key={h.id} to={`/host/listings/${h.id}`} className="lrow">
              <Cover photo={h.photo} look={h.look} id={h.id} name={h.name} />
              <span><span className="lrow-t block">{h.name}</span><span className="lrow-s">{plural(h.rooms, 'room')}{h.rating ? `, rated ${h.rating}` : ''}</span></span>
              <span className="lrow-end"><Badge status={h.status} /></span>
            </Link>
          ))}</div>
        </section>
      </div>
    </div>
  );
}

type Listing = { id: string; name: string; city: string; state: string; status: string; review_note: string | null; look: number; stars: number; kind: Kind; photo: string | null; room_types: number; rooms: number; from_cents: number | null; upcoming: number };

export function HostListings() {
  const user = useRequire([...OWNER]);
  const { data, error, reload } = useData<Listing[]>(user ? '/host/hotels' : null);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  return (
    <div className="wrap page">
      <PageHead title="Listings" sub="New listings and edits to rejected ones go to our team for review before guests see them.">
        <Link to="/host/listings/new" className="btn btn-primary"><Icon name="plus" />Add a listing</Link>
      </PageHead>
      {data.length ? (
        <div className="panel list-rows">{data.map((h) => (
          <Link key={h.id} to={`/host/listings/${h.id}`} className="lrow">
            <Cover photo={h.photo} look={h.look} id={h.id} name={h.name} />
            <span>
              <span className="lrow-t block">{h.name}</span>
              <span className="lrow-s block">{KINDS[h.kind]}, {h.city}, {h.state} <Stars n={h.stars} /></span>
              <span className="lrow-s">{plural(h.room_types, 'room type')}, {plural(h.rooms, 'room')}{h.from_cents ? `, from ${money0(h.from_cents)} a night` : ''}</span>
              {h.status === 'rejected' && h.review_note && <span className="bad-t small block">To fix: {h.review_note}</span>}
              {h.status === 'pending' && !h.room_types && <span className="small block" style={{ color: 'var(--amber-ink)' }}>Add at least one room type so we can review it.</span>}
            </span>
            <span className="lrow-end"><Badge status={h.status} />{h.upcoming > 0 && <span className="lrow-s">{plural(h.upcoming, 'upcoming booking')}</span>}</span>
          </Link>
        ))}</div>
      ) : <div className="panel"><Empty icon="building" title="No listings yet" text="Add your hotel to start taking bookings."><Link to="/host/listings/new" className="btn btn-primary">Add a listing</Link></Empty></div>}
    </div>
  );
}

type Review = { id: string; rating: number; title: string; body: string; reply: string | null; replied_at: number | null; hidden: number; created_at: number; hotel_name: string; hotel_id: string; first_name: string; room_name: string };

export function HostReviews() {
  const user = useRequire([...OWNER]);
  const { data, error, reload } = useData<Review[]>(user ? '/host/reviews' : null);
  const [tab, setTab] = useState<'todo' | 'all'>('todo');
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  const todo = data.filter((r) => !r.reply);
  const list = tab === 'todo' ? todo : data;
  const avg = data.length ? (data.reduce((s, r) => s + r.rating, 0) / data.length).toFixed(1) : null;
  return (
    <div className="wrap page narrow">
      <PageHead title="Reviews" sub={avg ? `Guests rate your hotels ${avg} out of 5 across ${plural(data.length, 'review')}.` : 'Reviews from guests show up here after their stay.'} />
      <Tabs label="Reviews" value={tab} onChange={setTab} items={[['todo', 'Waiting for a reply', todo.length], ['all', 'All reviews', data.length]]} />
      <div className="stack" style={{ marginTop: 18 }}>
        {list.length ? list.map((r) => <ReviewCard key={r.id} r={r} onDone={reload} />) : <div className="panel"><Empty icon="star" title={tab === 'todo' ? 'Every review has a reply' : 'No reviews yet'} /></div>}
      </div>
    </div>
  );
}

function ReviewCard({ r, onDone }: { r: Review; onDone: () => void }) {
  const { toast } = useSession();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(r.reply ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api(`/host/reviews/${r.id}/reply`, { reply: text }); toast('Reply posted'); setOpen(false); onDone(); }
    catch (x) { setErr((x as ApiError).fields?.reply ?? (x as Error).message); } finally { setBusy(false); }
  };
  return (
    <article className="panel pad stack-sm">
      <div className="rv-head"><span className="rating-n num">{r.rating}</span><div><strong className="block">{r.title}</strong><span className="muted small">{r.first_name}, {r.room_name}, {r.hotel_name}, {stamp(r.created_at)}</span></div>
        {!!r.hidden && <Badge status="paused" label="Hidden by admin" />}</div>
      <p>{r.body}</p>
      {r.reply && !open && <div className="review-reply"><strong>Your reply</strong><p>{r.reply}</p></div>}
      {open ? (
        <form className="stack-sm" onSubmit={save}>
          <label htmlFor={`rp-${r.id}`} className="sr-only">Your reply</label>
          <textarea id={`rp-${r.id}`} className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thank the guest and answer anything they raised" autoFocus />
          {err && <span className="err" role="alert">{err}</span>}
          <div className="actions"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button><Button busy={busy} className="btn btn-primary btn-sm">Post reply</Button></div>
        </form>
      ) : <div><button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Icon name="chat" />{r.reply ? 'Edit reply' : 'Reply'}</button></div>}
    </article>
  );
}
