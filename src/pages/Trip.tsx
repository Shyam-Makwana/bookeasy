import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { addDays, LIMITS, POLICIES, todayISO, type Quote, type RoomType } from '../../shared/schema';
import { Facts, Messages, Receipt, type BookingDetail } from '../components/BookingParts';
import { Cover } from '../components/Facade';
import { Icon } from '../components/Icon';
import { Badge, Button, Dialog, Field, FormError, LoadError, PageSkel, Stepper } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { cancelLine, day, money, phone, time12 } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Detail = BookingDetail & { review: { rating: number; title: string; body: string; reply: string | null } | null; cancel: { allowed: boolean; refund_cents: number; free: boolean }; can_change: boolean; can_review: boolean };

export function Trip() {
  const user = useRequire();
  const { id } = useParams();
  const [p] = useSearchParams();
  const { data: b, error, reload } = useData<Detail>(user ? `/bookings/${id}` : null);
  const [dlg, setDlg] = useState<'cancel' | 'change' | null>(null);
  useEffect(() => { if (b && location.hash === '#messages') setTimeout(() => document.getElementById('messages')?.scrollIntoView(), 80); }, [b]);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!b || !user) return <PageSkel />;
  const mine = b.user_id === user.id;
  const active = b.status === 'confirmed' || b.status === 'checked_in';

  return (
    <div className="wrap page">
      <Link to="/trips" className="back no-print"><Icon name="back" />Trips</Link>
      {p.get('new') && <div className="alert alert-ok no-print" style={{ marginBottom: 20 }}><Icon name="check" /><span><strong>You are booked.</strong> We emailed the confirmation to {b.guest_email}. Show booking {b.ref} at the front desk.</span></div>}
      <div className="receipt-only"><h2>BookEasy receipt</h2></div>
      <div className="trip-grid">
        <div className="stack">
          <div className="panel pad stack">
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div><div className="row"><Badge status={b.status} /><span className="tag-ref num">{b.ref}</span></div><h1 style={{ marginTop: 8 }}>{b.hotel_name}</h1>
                <p className="muted">{b.hotel_address}, {b.hotel_city}, {b.hotel_state}</p></div>
              <div className="row no-print"><Link to={`/stays/${b.hotel_id}`} className="btn btn-ghost btn-sm">View hotel</Link></div>
            </div>
            <Facts b={b} />
            {b.status === 'cancelled' && <div className="alert alert-err"><Icon name="info" /><span>Cancelled by {b.cancelled_by === 'hotel' ? 'the hotel' : 'you'}{b.cancel_reason ? `: ${b.cancel_reason}` : ''}. {b.refund_cents ? `${money(b.refund_cents)} was refunded to your card.` : 'No refund was due.'}</span></div>}
            {b.status === 'checked_in' && <div className="alert alert-blue"><Icon name="key" /><span>You are checked in. Enjoy your stay. Check out by {time12(b.checkout_time)} on {day(b.checkout)}.</span></div>}
            {(b.requests || b.arrival) && <p className="small"><strong>Your notes:</strong> {[b.arrival && `arriving ${b.arrival.toLowerCase()}`, b.requests].filter(Boolean).join('. ')}</p>}
            {mine && active && (
              <div className="row no-print">
                {b.can_change && <button className="btn btn-ghost" onClick={() => setDlg('change')}><Icon name="calendar" />Change dates or rooms</button>}
                {b.cancel.allowed && <button className="btn btn-ghost" onClick={() => setDlg('cancel')}><Icon name="x" />Cancel booking</button>}
                <a href={`tel:${b.hotel_phone}`} className="btn btn-ghost"><Icon name="chat" />Call {phone(b.hotel_phone)}</a>
              </div>
            )}
            {mine && b.status === 'confirmed' && (
              <p className="muted small">{cancelLine(b.policy, b.checkin)}</p>
            )}
          </div>
          {b.can_review && <ReviewForm id={b.id} onDone={reload} />}
          {b.review && (
            <section className="panel pad stack-sm" aria-label="Your review">
              <h2 className="h3">Your review</h2>
              <p><strong>{b.review.rating} out of 5. {b.review.title}</strong></p><p>{b.review.body}</p>
              {b.review.reply && <div className="review-reply"><strong>Reply from the hotel</strong><p>{b.review.reply}</p></div>}
            </section>
          )}
          <Messages bookingId={b.id} canWrite={mine && b.status !== 'cancelled'} other={b.hotel_name} />
        </div>
        <aside className="aside-sticky">
          <div className="panel pad stack">
            <Cover photo={b.hotel_photo} look={b.hotel_look} id={b.hotel_id} name={b.hotel_name} />
            <h2 className="h3">Receipt</h2>
            <Receipt b={b} />
            <button className="btn btn-ghost btn-block no-print" onClick={() => print()}><Icon name="print" />Print or save as PDF</button>
          </div>
        </aside>
      </div>
      {dlg === 'cancel' && <CancelDialog b={b} onClose={() => setDlg(null)} onDone={() => { setDlg(null); reload(); }} />}
      {dlg === 'change' && <ChangeDialog b={b} onClose={() => setDlg(null)} onDone={() => { setDlg(null); reload(); }} />}
    </div>
  );
}

function CancelDialog({ b, onClose, onDone }: { b: Detail; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setErr(null);
    try { const r = await api<{ refund_cents: number }>(`/bookings/${b.id}/cancel`, { reason }); toast(r.refund_cents ? `Cancelled. ${money(r.refund_cents)} is on its way back.` : 'Cancelled'); onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="Cancel this booking?" onClose={onClose}>
      <FormError msg={err} />
      <div className="lines">
        <div><span>You paid</span><span className="num">{money(b.total_cents)}</span></div>
        <div className="total"><span>Refund to your card</span><span className="num">{money(b.cancel.refund_cents)}</span></div>
      </div>
      <p className="muted small">{b.cancel.free ? 'You are inside the free cancellation window, so you get everything back.' : POLICIES[b.policy].text}</p>
      <Field id="reason" label="Reason (optional)" hint="Helps the hotel. They will see it."><input id="reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="actions"><button className="btn btn-ghost" onClick={onClose}>Keep booking</button><Button busy={busy} className="btn btn-danger" onClick={go}>Cancel booking</Button></div>
    </Dialog>
  );
}

function ChangeDialog({ b, onClose, onDone }: { b: Detail; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [s, setS] = useState({ checkin: b.checkin, checkout: b.checkout, rooms: b.rooms, guests: b.guests, room_type_id: b.room_type_id });
  const [types, setTypes] = useState<RoomType[]>([]);
  const [q, setQ] = useState<{ quote: Quote; diff_cents: number; room_name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ rooms: RoomType[] }>(`/stays/${b.hotel_id}`).then((d) => setTypes(d.rooms)).catch(() => {}); }, [b.hotel_id]);
  useEffect(() => {
    setQ(null); setErr(null);
    if (s.checkout <= s.checkin) return setErr('Check out must be after check in');
    const t = setTimeout(() => api<typeof q>(`/bookings/${b.id}/change-quote`, s).then(setQ).catch((e: ApiError) => setErr(Object.values(e.fields)[0] ?? e.message)), 250);
    return () => clearTimeout(t);
  }, [s, b.id]);
  const set = (k: keyof typeof s, v: string | number) => setS((p) => { const n = { ...p, [k]: v }; if (k === 'checkin' && n.checkout <= n.checkin) n.checkout = addDays(n.checkin, 1); return n; });
  const same = s.checkin === b.checkin && s.checkout === b.checkout && s.rooms === b.rooms && s.guests === b.guests && s.room_type_id === b.room_type_id;
  const go = async () => {
    setBusy(true); setErr(null);
    try { await api(`/bookings/${b.id}/change`, s); toast('Booking changed'); onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="Change your booking" onClose={onClose} wide>
      <div className="grid2">
        <Field id="ci" label="Check in"><input id="ci" className="input" type="date" min={todayISO(1)} value={s.checkin} onChange={(e) => e.target.value && set('checkin', e.target.value)} /></Field>
        <Field id="co" label="Check out"><input id="co" className="input" type="date" min={addDays(s.checkin, 1)} max={addDays(s.checkin, LIMITS.maxNights)} value={s.checkout} onChange={(e) => e.target.value && set('checkout', e.target.value)} /></Field>
      </div>
      <Field id="rt" label="Room"><select id="rt" className="input" value={s.room_type_id} onChange={(e) => set('room_type_id', e.target.value)}>{(types.length ? types : [{ id: b.room_type_id, name: b.room_name } as RoomType]).map((t) => <option key={t.id} value={t.id}>{t.name}{t.guests ? `, sleeps ${t.guests}` : ''}</option>)}</select></Field>
      <div className="grid2"><Stepper id="cg" label="Guests" value={s.guests} min={1} max={s.rooms * 6} onChange={(n) => set('guests', n)} /><Stepper id="cr" label="Rooms" value={s.rooms} min={1} max={LIMITS.maxRooms} onChange={(n) => set('rooms', n)} /></div>
      <FormError msg={err} />
      {q && !same && (
        <div className="lines panel pad">
          <div><span>New total</span><span className="num">{money(q.quote.total_cents)}</span></div>
          <div><span>You paid</span><span className="num">{money(b.total_cents)}</span></div>
          <div className="total"><span>{q.diff_cents > 0 ? 'You pay now' : q.diff_cents < 0 ? 'Refund to your card' : 'Difference'}</span><span className="num">{money(Math.abs(q.diff_cents))}</span></div>
          {b.discount_cents > 0 && <p className="muted small">Your promo code does not carry over to a changed booking.</p>}
        </div>
      )}
      <div className="actions"><button className="btn btn-ghost" onClick={onClose}>Keep as is</button><Button busy={busy} disabled={!q || same} onClick={go}>Save changes</Button></div>
    </Dialog>
  );
}

function ReviewForm({ id, onDone }: { id: string; onDone: () => void }) {
  const { toast } = useSession();
  const [rating, setRating] = useState(0);
  const [f, setF] = useState({ title: '', body: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return setErrs({ rating: 'Pick a star rating' });
    setBusy(true); setErrs({});
    try { await api(`/bookings/${id}/review`, { rating, ...f }); toast('Thanks for your review'); onDone(); }
    catch (x) { setErrs((x as ApiError).fields ?? { body: (x as Error).message }); } finally { setBusy(false); }
  };
  return (
    <form className="panel pad stack" onSubmit={submit} noValidate aria-labelledby="rv-t">
      <div><h2 id="rv-t" className="h3">How was your stay?</h2><p className="muted small">Your review helps other travelers. The hotel can reply.</p></div>
      <div className="field"><span className="legend" id="rate-l">Rating</span>
        <div className="rate-pick" role="radiogroup" aria-labelledby="rate-l">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}><Icon name="star" /></button>)}</div>
        {errs.rating && <span className="err">{errs.rating}</span>}</div>
      <Field id="rv-title" label="Title" error={errs.title}><input id="rv-title" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Great base for a weekend" /></Field>
      <Field id="rv-body" label="Your review" error={errs.body}><textarea id="rv-body" className="input" rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      <div className="actions"><Button busy={busy}>Post review</Button></div>
    </form>
  );
}
