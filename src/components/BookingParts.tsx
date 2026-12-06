import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { day, money, phone, plural, stamp, time12 } from '../lib/format';
import { useSession } from '../lib/session';
import { Icon } from './Icon';
import { Button, Skel } from './ui';

export type Payment = { id: string; kind: 'charge' | 'refund'; amount_cents: number; note: string; card_last4?: string; created_at: number };
export type BookingDetail = {
  id: string; ref: string; hotel_id: string; hotel_name: string; hotel_city: string; hotel_state: string; hotel_address: string; hotel_phone: string; hotel_look: number; hotel_photo: string | null;
  room_type_id: string; room_name: string; checkin: string; checkout: string; nights: number; rooms: number; guests: number; status: string; policy: 'flexible' | 'moderate' | 'strict';
  guest_name: string; guest_email: string; guest_phone: string; billing_address: string; billing_city: string; billing_state: string; billing_zip: string; arrival: string | null; requests: string | null;
  promo_code: string | null; room_cents: number; discount_cents: number; fee_cents: number; tax_cents: number; total_cents: number; refund_cents: number; cancelled_by: string | null; cancel_reason: string | null;
  checkin_time: string; checkout_time: string; created_at: number; user_id: string; owner_id: string; payments: Payment[];
};

export function Facts({ b }: { b: BookingDetail }) {
  return (
    <div className="facts">
      <div className="fact"><span>Check in</span><strong>{day(b.checkin)}</strong><span className="muted small">from {time12(b.checkin_time)}</span></div>
      <div className="fact"><span>Check out</span><strong>{day(b.checkout)}</strong><span className="muted small">by {time12(b.checkout_time)}</span></div>
      <div className="fact"><span>Room</span><strong>{b.rooms} x {b.room_name}</strong><span className="muted small">{plural(b.nights, 'night')}</span></div>
      <div className="fact"><span>Guests</span><strong>{b.guests}</strong><span className="muted small">{b.guest_name}</span></div>
    </div>
  );
}

export function Receipt({ b, payer = 'You' }: { b: BookingDetail; payer?: string }) {
  const paid = b.payments.reduce((s, p) => s + (p.kind === 'charge' ? p.amount_cents : -p.amount_cents), 0);
  return (
    <div className="stack">
      <div className="lines">
        <div><span>{plural(b.rooms, 'room')} x {plural(b.nights, 'night')}</span><span className="num">{money(b.room_cents)}</span></div>
        {b.discount_cents > 0 && <div className="disc"><span>Code {b.promo_code}</span><span className="num">-{money(b.discount_cents)}</span></div>}
        <div><span>Service fee</span><span className="num">{money(b.fee_cents)}</span></div>
        <div><span>Taxes</span><span className="num">{money(b.tax_cents)}</span></div>
        <div className="total"><span>Booking total</span><span className="num">{money(b.total_cents)}</span></div>
      </div>
      <div>
        <h3 className="h3" style={{ fontSize: '0.95rem', marginBottom: 8 }}>Payments</h3>
        <div className="lines">
          {b.payments.map((p) => <div key={p.id}><span>{p.note} <span className="muted small">{stamp(p.created_at)}{p.card_last4 ? `, card ending ${p.card_last4}` : ''}</span></span><span className={`num${p.kind === 'refund' ? ' ok-t' : ''}`}>{p.kind === 'refund' ? '-' : ''}{money(p.amount_cents)}</span></div>)}
          <div className="total"><span>{payer} paid</span><span className="num">{money(paid)}</span></div>
        </div>
      </div>
      <p className="muted small">Billing: {b.billing_address}, {b.billing_city}, {b.billing_state} {b.billing_zip}. Hotel: {b.hotel_address}, {b.hotel_city}, {b.hotel_state}, {phone(b.hotel_phone)}.</p>
    </div>
  );
}

type Msg = { id: string; body: string; created_at: number; sender_id: string; first_name: string; side: 'hotel' | 'guest' };

export function Messages({ bookingId, canWrite, other }: { bookingId: string; canWrite: boolean; other: string }) {
  const { user, refreshUnread } = useSession();
  const [list, setList] = useState<Msg[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const load = () => api<Msg[]>(`/bookings/${bookingId}/messages`).then((m) => { setList(m); refreshUnread(); }).catch(() => setList([]));
  useEffect(() => { load(); }, [bookingId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = end.current?.parentElement; if (t) t.scrollTop = t.scrollHeight; }, [list]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setErr(null);
    try { await api(`/bookings/${bookingId}/messages`, { body: text }); setText(''); await load(); }
    catch (x) { setErr((x as ApiError).fields?.body ?? (x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <section className="panel pad stack" id="messages" aria-labelledby="msg-t">
      <h2 id="msg-t" className="h3">Messages with {other}</h2>
      {!list ? <Skel h={60} /> : list.length === 0 ? <p className="muted small">No messages yet. Ask about early check in, parking or anything else.</p> : (
        <div className="thread" aria-live="polite">
          {list.map((m) => <div key={m.id} className={`bubble${m.sender_id === user?.id ? ' me' : ''}`}>{m.body}<small>{m.sender_id === user?.id ? 'You' : m.first_name}, {stamp(m.created_at)}</small></div>)}
          <div ref={end} />
        </div>
      )}
      {canWrite && (
        <form className="compose" onSubmit={send}>
          <label htmlFor="msg" className="sr-only">Message</label>
          <textarea id="msg" className="input" rows={2} placeholder={`Write to ${other}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e); }} />
          <Button busy={busy} aria-label="Send message"><Icon name="send" /></Button>
        </form>
      )}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  );
}
