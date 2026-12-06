import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { freeUntil, POLICIES, quote, todayISO, US_STATES, type Policy, type RoomType } from '../../shared/schema';
import { Cover } from '../components/Facade';
import { Icon } from '../components/Icon';
import { Button, Field, FormError, LoadError, PageHead, PageSkel, Stars } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { cancelLine, day, money, plural, time12 } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Data = { hotel: { id: string; name: string; city: string; state: string; stars: number; look: number; policy: Policy; weekend_pct: number; checkin_time: string; owner_id: string }; photos: string[]; rooms: (RoomType & { fits: boolean })[] };

export default function Book() {
  const user = useRequire();
  const [p] = useSearchParams();
  const nav = useNavigate();
  const { toast } = useSession();
  const stayQ = new URLSearchParams({ checkin: p.get('checkin') ?? '', checkout: p.get('checkout') ?? '', rooms: p.get('rooms') ?? '1', guests: p.get('guests') ?? '2' }).toString();
  const { data, error } = useData<Data>(user ? `/stays/${p.get('hotel')}?${stayQ}` : null);
  const [f, setF] = useState<Record<string, string>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [promo, setPromo] = useState<{ code: string; description: string; discount_cents: number } | null>(null);
  const [promoIn, setPromoIn] = useState('');
  const [promoErr, setPromoErr] = useState<string | null>(null);

  if (!user) return <PageSkel />;
  if (error) return <LoadError msg={error} />;
  if (!data) return <PageSkel />;
  const room = data.rooms.find((r) => r.id === p.get('room'));
  const checkin = p.get('checkin')!, checkout = p.get('checkout')!, rooms = Number(p.get('rooms')) || 1, guests = Number(p.get('guests')) || 2;
  if (!room || !room.fits) return <LoadError msg="That room is not available for these dates any more. Go back and pick another." />;
  const h = data.hotel;
  const base = quote(room.price_cents, rooms, checkin, checkout, h.weekend_pct);
  const q = promo ? quote(room.price_cents, rooms, checkin, checkout, h.weekend_pct, promo.discount_cents) : base;
  const v = (k: string, d = '') => f[k] ?? d;
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const free = todayISO() < freeUntil(h.policy, checkin);

  const applyPromo = async () => {
    setPromoErr(null);
    if (!promoIn.trim()) return;
    try { setPromo(await api(`/promo/${encodeURIComponent(promoIn.trim())}?room_cents=${base.room_cents}`)); }
    catch (e) { setPromo(null); setPromoErr((e as ApiError).fields?.promo ?? (e as Error).message); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErrs({}); setFormErr(null);
    try {
      const r = await api<{ id: string }>('/bookings', {
        hotel_id: h.id, room_type_id: room.id, checkin, checkout, rooms, guests,
        guest_name: v('guest_name', `${user.first_name} ${user.last_name}`), guest_email: v('guest_email', user.email), guest_phone: v('guest_phone', user.phone ?? ''),
        billing_address: v('billing_address'), billing_city: v('billing_city'), billing_state: v('billing_state'), billing_zip: v('billing_zip'),
        arrival: v('arrival'), requests: v('requests'), promo: promo?.code,
      });
      toast('Booked. Have a great trip.');
      nav(`/trips/${r.id}?new=1`);
    } catch (x) {
      const er = x as ApiError;
      setErrs(er.fields ?? {}); setFormErr(er.message);
      document.querySelector('.alert-err')?.scrollIntoView({ block: 'center' });
    } finally { setBusy(false); }
  };

  return (
    <div className="wrap page">
      <PageHead title="Confirm and pay" back={{ to: `/stays/${h.id}?${stayQ}`, label: h.name }} />
      <form className="book-grid" onSubmit={submit} noValidate>
        <div className="panel pad">
          <FormError msg={formErr} />
          <section className="form-sec" aria-labelledby="g-t">
            <h2 id="g-t">Who is checking in</h2>
            <div className="grid2">
              <Field id="guest_name" label="Full name" error={errs.guest_name}><input id="guest_name" className="input" autoComplete="name" value={v('guest_name', `${user.first_name} ${user.last_name}`)} onChange={set('guest_name')} /></Field>
              <Field id="guest_phone" label="Mobile number" error={errs.guest_phone} hint="The hotel uses this only about your stay"><input id="guest_phone" className="input" type="tel" autoComplete="tel" value={v('guest_phone', user.phone ?? '')} onChange={set('guest_phone')} /></Field>
            </div>
            <Field id="guest_email" label="Email for the confirmation" error={errs.guest_email}><input id="guest_email" className="input" type="email" autoComplete="email" value={v('guest_email', user.email)} onChange={set('guest_email')} /></Field>
          </section>
          <section className="form-sec" aria-labelledby="b-t">
            <h2 id="b-t">Billing address</h2>
            <Field id="billing_address" label="Street address" error={errs.billing_address}><input id="billing_address" className="input" autoComplete="street-address" value={v('billing_address')} onChange={set('billing_address')} /></Field>
            <div className="grid3">
              <Field id="billing_city" label="City" error={errs.billing_city}><input id="billing_city" className="input" autoComplete="address-level2" value={v('billing_city')} onChange={set('billing_city')} /></Field>
              <Field id="billing_state" label="State" error={errs.billing_state}><select id="billing_state" className="input" autoComplete="address-level1" value={v('billing_state')} onChange={set('billing_state')}><option value="">Choose</option>{US_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field id="billing_zip" label="ZIP code" error={errs.billing_zip}><input id="billing_zip" className="input" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={v('billing_zip')} onChange={set('billing_zip')} /></Field>
            </div>
          </section>
          <section className="form-sec" aria-labelledby="x-t">
            <h2 id="x-t">Your stay</h2>
            <Field id="arrival" label="Arrival time (optional)" hint={`Check in starts at ${time12(h.checkin_time)}`}>
              <select id="arrival" className="input" value={v('arrival')} onChange={set('arrival')}><option value="">I do not know yet</option>{['Before noon', '12 to 3 pm', '3 to 6 pm', '6 to 9 pm', 'After 9 pm'].map((t) => <option key={t}>{t}</option>)}</select>
            </Field>
            <Field id="requests" label="Requests for the hotel (optional)" error={errs.requests} hint="Like a crib, a quiet room or a late check in. Not guaranteed, but the hotel sees it."><textarea id="requests" className="input" rows={3} value={v('requests')} onChange={set('requests')} /></Field>
          </section>
          <section className="form-sec" aria-labelledby="p-t">
            <h2 id="p-t">Payment</h2>
            <div className="fake-card"><Icon name="shield" /><span><strong>Demo payment.</strong> No card is needed and nothing is charged. A real site would show a secure card form here.</span></div>
          </section>
          <div className="form-sec">
            <p className="muted small">By booking you agree to the hotel's rules and the {POLICIES[h.policy].label.toLowerCase()} cancellation policy shown in your summary.</p>
            <Button busy={busy} className="btn btn-primary btn-lg btn-block">Book for {money(q.total_cents)}</Button>
          </div>
        </div>

        <aside className="aside-sticky" aria-label="Booking summary">
          <div className="panel pad summary">
            <div className="summary-hotel">
              <Cover photo={data.photos[0] ?? null} look={h.look} id={h.id} name={h.name} />
              <div><Stars n={h.stars} /><strong className="block">{h.name}</strong><span className="muted small">{h.city}, {h.state}</span></div>
            </div>
            <div className="lines">
              <div><span>Check in</span><strong>{day(checkin)}</strong></div>
              <div><span>Check out</span><strong>{day(checkout)}</strong></div>
              <div><span>Room</span><strong>{rooms} x {room.name}</strong></div>
              <div><span>Guests</span><strong>{guests}</strong></div>
            </div>
            <div className="lines">
              <div><span>{plural(rooms, 'room')} x {plural(q.nights, 'night')}</span><span className="num">{money(q.room_cents)}</span></div>
              {q.discount_cents > 0 && <div className="disc"><span>Code {promo!.code}</span><span className="num">-{money(q.discount_cents)}</span></div>}
              <div><span>Service fee</span><span className="num">{money(q.fee_cents)}</span></div>
              <div><span>Taxes</span><span className="num">{money(q.tax_cents)}</span></div>
              <div className="total"><span>Total</span><span className="num">{money(q.total_cents)}</span></div>
            </div>
            <details className="more"><summary>Price for each night<Icon name="down" /></summary>
              <div className="lines" style={{ marginTop: 10 }}>{q.per_night.map((n) => <div key={n.night}><span>{day(n.night)}</span><span className="num">{money(n.cents * rooms)}</span></div>)}</div>
            </details>
            <div className="field">
              <label htmlFor="promo">Promo code</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input id="promo" className="input" value={promoIn} onChange={(e) => setPromoIn(e.target.value.toUpperCase())} placeholder="WELCOME10" style={{ height: 42 }} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={applyPromo}>Apply</button>
              </div>
              {promoErr && <span className="err" role="alert">{promoErr}</span>}
              {promo && <span className="ok-t small" role="status">{promo.description}</span>}
            </div>
            <div className={`alert ${free ? 'alert-ok' : 'alert-info'}`}><Icon name={free ? 'check' : 'info'} /><span>{cancelLine(h.policy, checkin)}</span></div>
            <p className="muted small">Questions? <Link to="/about#policies">How cancellations work</Link></p>
          </div>
        </aside>
      </form>
    </div>
  );
}
