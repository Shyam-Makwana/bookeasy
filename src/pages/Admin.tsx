import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { KINDS, type Booking, type Kind } from '../../shared/schema';
import { Cover } from '../components/Facade';
import { Icon } from '../components/Icon';
import { Badge, Bars, Button, Dialog, Empty, Field, LoadError, PageHead, PageSkel, Stat, Tabs } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { ago, dayShort, money0, plural } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';
import { BookingTable } from './HostBookings';

const ADMIN = ['admin'] as const;
type Overview = {
  guests: number; owners: number; live: number; active_bookings: number; subscribers: number; reviews: number; avg_rating: number | null;
  gross_month: number; fees_month: number; bookings_month: number; cancels_month: number;
  days: { day: string; n: number; cents: number }[]; cities: { city: string; n: number; cents: number }[];
  pending: { id: string; name: string; city: string; state: string; created_at: number; owner: string }[];
};

export function AdminOverview() {
  const user = useRequire([...ADMIN]);
  const { data: d, error, reload } = useData<Overview>(user ? '/admin/overview' : null);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!d) return <PageSkel />;
  const top = Math.max(1, ...d.cities.map((c) => c.n));
  return (
    <div className="wrap page">
      <PageHead title="Admin" sub="The whole marketplace at a glance." />
      <div className="stats">
        <Stat icon="receipt" label="Booked this month" value={money0(d.gross_month)} sub={`${plural(d.bookings_month, 'booking')}, ${d.cancels_month} cancelled`} />
        <Stat icon="chart" label="Service fees this month" value={money0(d.fees_month)} sub="What BookEasy keeps" />
        <Stat icon="building" label="Live listings" value={d.live} sub={d.pending.length ? <Link to="/admin/listings">{plural(d.pending.length, 'listing')} to review</Link> : 'Nothing to review'} />
        <Stat icon="users" label="Travelers" value={d.guests} sub={`${plural(d.owners, 'hotel owner')}, ${plural(d.subscribers, 'subscriber')}`} />
      </div>
      <div className="split wide-l" style={{ marginTop: 24 }}>
        <section className="panel pad stack" aria-labelledby="dl-t">
          <div className="row between"><h2 id="dl-t" className="h3">Bookings made, last 30 days</h2><span className="muted small">{plural(d.active_bookings, 'active booking')}</span></div>
          <Bars label="Bookings per day" format={(n) => plural(n, 'booking')} data={d.days.map((x, i) => ({ key: x.day, label: i % 7 === 1 && i < 25 ? dayShort(x.day) : '', value: x.n }))} />
        </section>
        <section className="panel pad stack" aria-labelledby="ct-t">
          <h2 id="ct-t" className="h3">Top cities</h2>
          <div className="hist wide">{d.cities.map((c) => (
            <div key={c.city} className="hist-r"><span>{c.city}</span><span className="hist-bar"><span style={{ width: `${(c.n / top) * 100}%` }} /></span><span className="num small">{c.n}</span></div>
          ))}</div>
          <p className="muted small">{plural(d.reviews, 'review')}{d.avg_rating ? `, average ${d.avg_rating.toFixed(2)} out of 5` : ''}</p>
        </section>
      </div>
      <section className="panel" style={{ marginTop: 24 }} aria-labelledby="pd-t">
        <div className="pad row between" style={{ paddingBottom: 6 }}><h2 id="pd-t" className="h3">Waiting for review</h2><Link to="/admin/listings" className="small">All listings</Link></div>
        {d.pending.length ? <div className="list-rows">{d.pending.map((h) => (
          <Link key={h.id} to="/admin/listings" className="lrow">
            <span className="room-ic" aria-hidden="true"><Icon name="building" /></span>
            <span><span className="lrow-t block">{h.name}</span><span className="lrow-s">{h.city}, {h.state}, by {h.owner}</span></span>
            <span className="lrow-end lrow-s">Sent {ago(h.created_at)}</span>
          </Link>
        ))}</div> : <p className="pad muted" style={{ paddingTop: 0 }}>Nothing is waiting. Nice.</p>}
      </section>
    </div>
  );
}

type Listing = { id: string; name: string; city: string; state: string; status: string; review_note: string | null; look: number; stars: number; kind: Kind; created_at: number; updated_at: number; owner: string; owner_email: string; photo: string | null; room_types: number; bookings: number; rating: number | null };
type LTab = 'pending' | 'live' | 'paused' | 'rejected' | 'all';

export function AdminListings() {
  const user = useRequire([...ADMIN]);
  const [p, setP] = useSearchParams();
  const tab = (p.get('status') ?? 'pending') as LTab;
  const { data, error, reload } = useData<Listing[]>(user ? `/admin/hotels?status=${tab}` : null);
  const [act, setAct] = useState<{ h: Listing; action: 'reject' | 'pause' } | null>(null);
  const { toast } = useSession();
  const quick = async (h: Listing, action: 'approve' | 'restore') => {
    try { await api(`/admin/hotels/${h.id}/${action}`, {}); toast(`${h.name} is live`); reload(); }
    catch (x) { toast((x as Error).message); }
  };
  return (
    <div className="wrap page">
      <PageHead title="Listings" sub="Approve new hotels, send them back with notes, or pause ones that break the rules." />
      <Tabs label="Listing status" value={tab} onChange={(s) => setP({ status: s }, { replace: true })} items={[['pending', 'To review'], ['live', 'Live'], ['paused', 'Paused'], ['rejected', 'Needs changes'], ['all', 'All']]} />
      <div style={{ marginTop: 18 }}>
        {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.length ? (
          <div className="panel list-rows">{data.map((h) => (
            <div key={h.id} className="lrow">
              <Cover photo={h.photo} look={h.look} id={h.id} name={h.name} />
              <span>
                <span className="lrow-t block">{h.status === 'live' ? <Link to={`/stays/${h.id}`}>{h.name}</Link> : h.name}</span>
                <span className="lrow-s block">{KINDS[h.kind]}, {h.stars} star, {h.city}, {h.state}. Owner {h.owner}</span>
                <span className="lrow-s">{plural(h.room_types, 'room type')}, {plural(h.bookings, 'booking')}{h.rating ? `, rated ${h.rating}` : ''}, updated {ago(h.updated_at)}</span>
                {h.review_note && <span className="small block muted">Note: {h.review_note}</span>}
              </span>
              <span className="lrow-end">
                <Badge status={h.status} />
                <span className="row" style={{ gap: 6 }}>
                  {(h.status === 'pending' || h.status === 'rejected') && <button className="btn btn-ok btn-sm" onClick={() => quick(h, 'approve')}>Approve</button>}
                  {h.status === 'pending' && <button className="btn btn-ghost btn-sm" onClick={() => setAct({ h, action: 'reject' })}>Ask for changes</button>}
                  {h.status === 'live' && <button className="btn btn-ghost btn-sm" onClick={() => setAct({ h, action: 'pause' })}>Pause</button>}
                  {h.status === 'paused' && <button className="btn btn-primary btn-sm" onClick={() => quick(h, 'restore')}>Restore</button>}
                </span>
              </span>
            </div>
          ))}</div>
        ) : <div className="panel"><Empty icon="building" title={tab === 'pending' ? 'Nothing to review' : 'No listings here'} /></div>}
      </div>
      {act && <NoteDialog {...act} onClose={() => setAct(null)} onDone={() => { setAct(null); reload(); }} />}
    </div>
  );
}

function NoteDialog({ h, action, onClose, onDone }: { h: Listing; action: 'reject' | 'pause'; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr(undefined);
    try { await api(`/admin/hotels/${h.id}/${action}`, { note }); toast(action === 'reject' ? 'Sent back to the owner' : 'Listing paused'); onDone(); }
    catch (x) { const er = x as ApiError; setErr(er.fields?.note ?? er.message); } finally { setBusy(false); }
  };
  return (
    <Dialog title={action === 'reject' ? `Ask for changes to ${h.name}` : `Pause ${h.name}?`} onClose={onClose}>
      <p className="muted">{action === 'reject' ? 'The owner gets your note and can fix the listing. It comes back here when they save.' : 'The listing leaves search right away. Existing bookings stay. The owner gets your note.'}</p>
      <Field id="note" label="Note for the owner" error={err}><textarea id="note" className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={action === 'reject' ? 'Add at least three photos of the rooms' : 'Several guests reported the pool closed for weeks'} /></Field>
      <div className="actions"><button className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy} className={action === 'pause' ? 'btn btn-danger' : 'btn btn-primary'} onClick={go}>{action === 'reject' ? 'Send to owner' : 'Pause listing'}</Button></div>
    </Dialog>
  );
}

export function AdminBookings() {
  const user = useRequire([...ADMIN]);
  const [p, setP] = useSearchParams();
  const [q, setQ] = useState(p.get('q') ?? '');
  const status = p.get('status') ?? '';
  const qs = new URLSearchParams({ ...(status ? { status } : {}), ...(p.get('q') ? { q: p.get('q')! } : {}) }).toString();
  const { data, error, reload } = useData<(Booking & { user_email: string })[]>(user ? `/admin/bookings?${qs}` : null);
  const go = (next: Record<string, string>) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(next)) v ? n.set(k, v) : n.delete(k); setP(n, { replace: true }); };
  return (
    <div className="wrap page">
      <PageHead title="Bookings" sub="Every booking on BookEasy, newest first." />
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); go({ q }); }} role="search">
        <label htmlFor="aq" className="sr-only">Search bookings</label>
        <input id="aq" className="input" placeholder="Booking number, guest, hotel or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <label htmlFor="as" className="sr-only">Status</label>
        <select id="as" className="input" value={status} onChange={(e) => go({ status: e.target.value })}>
          <option value="">Any status</option><option value="confirmed">Confirmed</option><option value="checked_in">Checked in</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option>
        </select>
      </form>
      {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.length ? (
        <div className="panel"><BookingTable rows={data} href={(b) => `/host/bookings/${b.id}`} showUser /></div>
      ) : <div className="panel"><Empty icon="calendar" title="No bookings match" /></div>}
      {data && data.length === 100 && <p className="muted small" style={{ marginTop: 12 }}>Showing the newest 100. Search to narrow it down.</p>}    </div>
  );
}
