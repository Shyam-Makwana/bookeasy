import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import type { Booking } from '../../shared/schema';
import { Facts, Messages, Receipt, type BookingDetail } from '../components/BookingParts';
import { Icon } from '../components/Icon';
import { Badge, Button, Dialog, Empty, Field, FormError, LoadError, PageHead, PageSkel, Tabs } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { money, phone, plural, range, stamp } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Tab = 'upcoming' | 'in_house' | 'past' | 'cancelled';
const TABS: [Tab, string][] = [['upcoming', 'Upcoming'], ['in_house', 'In house'], ['past', 'Past'], ['cancelled', 'Cancelled']];

export function BookingTable({ rows, href, showUser }: { rows: (Booking & { user_email?: string })[]; href: (b: Booking) => string; showUser?: boolean }) {
  return (
    <table className="tbl">
      <thead><tr><th>Guest</th><th>Stay</th><th>Room</th><th>Status</th><th className="r">Total</th></tr></thead>
      <tbody>{rows.map((b) => (
        <tr key={b.id}>
          <td className="main"><Link to={href(b)}>{b.guest_name}</Link><span className="sub num">{b.ref}{showUser && b.user_email ? `, ${b.user_email}` : ''}{b.unread ? `, ${plural(b.unread, 'new message')}` : ''}</span></td>
          <td data-l="Stay">{range(b.checkin, b.checkout)}<span className="sub">{b.hotel_name}</span></td>
          <td data-l="Room">{b.rooms} x {b.room_name}<span className="sub">{plural(b.guests, 'guest')}</span></td>
          <td data-l="Status"><Badge status={b.status} /></td>
          <td data-l="Total" className="r num">{money(b.total_cents)}{b.refund_cents > 0 && <span className="sub">{money(b.refund_cents)} refunded</span>}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

export function HostBookings() {
  const user = useRequire(['owner', 'admin']);
  const [p, setP] = useSearchParams();
  const tab = (TABS.find(([t]) => t === p.get('tab'))?.[0] ?? 'upcoming') as Tab;
  const [q, setQ] = useState(p.get('q') ?? '');
  const hotel = p.get('hotel') ?? '';
  const qs = new URLSearchParams({ tab, ...(p.get('q') ? { q: p.get('q')! } : {}), ...(hotel ? { hotel } : {}) }).toString();
  const { data, error, reload } = useData<Booking[]>(user ? `/host/bookings?${qs}` : null);
  const { data: hotels } = useData<{ id: string; name: string }[]>(user ? '/host/hotels' : null);
  const go = (next: Record<string, string>) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(next)) v ? n.set(k, v) : n.delete(k); setP(n, { replace: true }); };
  return (
    <div className="wrap page">
      <PageHead title="Bookings" sub="Check guests in, answer their messages and cancel when you have to." />
      <Tabs label="Bookings" value={tab} onChange={(t) => go({ tab: t })} items={TABS} />
      <form className="toolbar" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); go({ q }); }} role="search">
        <label htmlFor="bq" className="sr-only">Search guest or booking number</label>
        <input id="bq" className="input" placeholder="Guest name or booking number" value={q} onChange={(e) => setQ(e.target.value)} />
        {hotels && hotels.length > 1 && (
          <><label htmlFor="bh" className="sr-only">Hotel</label>
          <select id="bh" className="input" value={hotel} onChange={(e) => go({ hotel: e.target.value })}><option value="">All hotels</option>{hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></>
        )}
      </form>
      {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.length ? (
        <div className="panel"><BookingTable rows={data} href={(b) => `/host/bookings/${b.id}`} /></div>
      ) : <div className="panel"><Empty icon="calendar" title={p.get('q') ? 'No bookings match that search' : `No ${TABS.find(([t]) => t === tab)![1].toLowerCase()} bookings`} /></div>}
    </div>
  );
}

type HostDetail = BookingDetail & { can_check_in: boolean; can_cancel: boolean };

export function HostBooking() {
  const user = useRequire(['owner', 'admin']);
  const { id } = useParams();
  const { toast } = useSession();
  const { data: b, error, reload } = useData<HostDetail>(user ? `/host/bookings/${id}` : null);
  const [cancel, setCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!b) return <PageSkel />;
  const checkIn = async () => {
    setBusy(true);
    try { await api(`/host/bookings/${b.id}/check-in`, {}); toast(`${b.guest_name.split(' ')[0]} is checked in`); reload(); }
    catch (x) { toast((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="wrap page">
      <PageHead title={b.guest_name} back={{ to: '/host/bookings', label: 'Bookings' }} sub={<><span className="num">{b.ref}</span>, booked {stamp(b.created_at)}</>}>
        <Badge status={b.status} />
        {b.can_check_in && <Button busy={busy} className="btn btn-ok" onClick={checkIn}><Icon name="key" />Check in</Button>}
        {b.can_cancel && <button className="btn btn-ghost" onClick={() => setCancel(true)}>Cancel booking</button>}
      </PageHead>
      <div className="trip-grid">
        <div className="stack">
          <div className="panel pad stack">
            <h2 className="h3">{b.hotel_name}</h2>
            <Facts b={b} />
            <div className="lines">
              <div><span>Email</span><a href={`mailto:${b.guest_email}`}>{b.guest_email}</a></div>
              <div><span>Phone</span><a href={`tel:${b.guest_phone}`}>{phone(b.guest_phone)}</a></div>
              {b.arrival && <div><span>Arriving</span><strong>{b.arrival}</strong></div>}
            </div>
            {b.requests && <div className="review-reply"><strong>Guest request</strong><p>{b.requests}</p></div>}
            {b.status === 'cancelled' && <div className="alert alert-err"><Icon name="info" /><span>Cancelled by {b.cancelled_by === 'hotel' ? 'your hotel' : 'the guest'}{b.cancel_reason ? `: ${b.cancel_reason}` : ''}. Refund {money(b.refund_cents)}.</span></div>}
          </div>
          <Messages bookingId={b.id} canWrite={b.status !== 'cancelled'} other={b.guest_name.split(' ')[0]} />
        </div>
        <aside className="aside-sticky"><div className="panel pad stack"><h2 className="h3">Payment</h2><Receipt b={b} payer="Guest" /></div></aside>
      </div>
      {cancel && <HostCancel b={b} onClose={() => setCancel(false)} onDone={() => { setCancel(false); reload(); }} />}
    </div>
  );
}

function HostCancel({ b, onClose, onDone }: { b: HostDetail; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr(null); setFieldErr(undefined);
    try { await api(`/host/bookings/${b.id}/cancel`, { reason }); toast('Booking cancelled and fully refunded'); onDone(); }
    catch (x) { const er = x as ApiError; if (er.fields?.reason) setFieldErr(er.fields.reason); else setErr(er.message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="Cancel this booking?" onClose={onClose}>
      <FormError msg={err} />
      <p>{b.guest_name} gets a full refund of <strong>{money(b.total_cents)}</strong> and an email with your reason. Hotels should cancel only when they cannot host the guest.</p>
      <Field id="hc-reason" label="Reason for the guest" error={fieldErr}><textarea id="hc-reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="A pipe burst and the room is closed for repairs" /></Field>
      <div className="actions"><button className="btn btn-ghost" onClick={onClose}>Keep booking</button><Button busy={busy} className="btn btn-danger" onClick={go}>Cancel and refund</Button></div>
    </Dialog>
  );
}
