import { Hono } from 'hono';
import { bookingSchema, cancelSchema, changeSchema, messageSchema, nightsBetween, promoDiscount, quote, refundFor, reviewSchema, todayISO } from '../../shared/schema';
import type { App } from '../env';
import { audit, rateLimit, requireUser } from '../lib/auth';
import { BOOKING_LIST_COLS, html, loadBooking, makeRef, tripLink, usd } from '../lib/booking';
import { newId } from '../lib/crypto';
import { ApiError, body, conflict, notFound, now } from '../lib/http';
import { checkDates, holdRooms, isSoldOut, releaseRooms, soldOut } from '../lib/inventory';
import { notify } from '../lib/notify';
import { findPromo, type Promo } from './stays';

export const bookings = new Hono<App>();

bookings.post('/', async (c) => {
  const u = requireUser(c);
  await rateLimit(c, 'book', 20, 3600_000, u.id);
  const d = await body(c, bookingSchema);
  const nights = checkDates(d.checkin, d.checkout);
  const rt = await c.env.DB.prepare(`SELECT rt.*, h.name AS hotel_name, h.owner_id, h.weekend_pct, h.policy, h.status FROM room_types rt JOIN hotels h ON h.id = rt.hotel_id
    WHERE rt.id = ? AND rt.hotel_id = ? AND rt.active = 1`).bind(d.room_type_id, d.hotel_id)
    .first<{ id: string; name: string; price_cents: number; count: number; guests: number; hotel_name: string; owner_id: string; weekend_pct: number; policy: 'flexible' | 'moderate' | 'strict'; status: string }>();
  if (!rt || rt.status !== 'live') throw notFound('That room');
  if (rt.owner_id === u.id) throw new ApiError(422, 'OWN_HOTEL', 'You cannot book a room at your own hotel.');
  if (rt.guests * d.rooms < d.guests) throw new ApiError(422, 'VALIDATION', `${d.rooms} ${rt.name} ${d.rooms === 1 ? 'room fits' : 'rooms fit'} up to ${rt.guests * d.rooms} guests. Add a room or pick a bigger one.`, { guests: 'Too many guests for these rooms' });
  let promo: Promo | null = null;
  const base = quote(rt.price_cents, d.rooms, d.checkin, d.checkout, rt.weekend_pct);
  if (d.promo) {
    promo = await findPromo(c.env.DB, d.promo);
    if (base.room_cents < promo.min_cents) throw new ApiError(422, 'PROMO_MIN', `This code needs a room total of at least ${usd(promo.min_cents)}.`, { promo: `Needs a room total of at least ${usd(promo.min_cents)}` });
  }
  const q = promo ? quote(rt.price_cents, d.rooms, d.checkin, d.checkout, rt.weekend_pct, promoDiscount(promo, base.room_cents)) : base;
  const id = newId(), ref = makeRef(), t = now();
  try {
    await c.env.DB.batch([
      ...holdRooms(c.env.DB, rt.id, rt.count, d.checkin, d.checkout, d.rooms),
      c.env.DB.prepare(`INSERT INTO bookings (id, ref, hotel_id, room_type_id, room_name, user_id, checkin, checkout, nights, rooms, guests, guest_name, guest_email, guest_phone,
          billing_address, billing_city, billing_state, billing_zip, arrival, requests, policy, promo_code, room_cents, discount_cents, fee_cents, tax_cents, total_cents, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`)
        .bind(id, ref, d.hotel_id, rt.id, rt.name, u.id, d.checkin, d.checkout, nights, d.rooms, d.guests, d.guest_name, d.guest_email, d.guest_phone,
          d.billing_address, d.billing_city, d.billing_state, d.billing_zip, d.arrival, d.requests, rt.policy, promo?.code ?? null,
          q.room_cents, q.discount_cents, q.fee_cents, q.tax_cents, q.total_cents, t, t),
      c.env.DB.prepare('INSERT INTO payments (id, booking_id, user_id, kind, amount_cents, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(newId(), id, u.id, 'charge', q.total_cents, 'Booking paid', t),
      ...(promo ? [c.env.DB.prepare('UPDATE promos SET uses = uses + 1 WHERE code = ?').bind(promo.code)] : []),
    ]);
  } catch (e) {
    if (isSoldOut(e)) throw soldOut();
    throw e;
  }
  const facts = { ref, hotel_name: rt.hotel_name, room_name: rt.name, checkin: d.checkin, checkout: d.checkout, nights, rooms: d.rooms, guests: d.guests, total_cents: q.total_cents };
  await audit(c, u.id, 'booking_created', id, { ref, total: q.total_cents });
  c.executionCtx.waitUntil(Promise.all([
    notify(c.env, u.id, { type: 'booking', title: `Booked: ${rt.hotel_name}`, body: `Your booking ${ref} is confirmed. We have sent the details to your email.`, link: tripLink({ id }), email: true, html: html('Your stay is booked. Show this booking number at the front desk.', facts) }),
    notify(c.env, rt.owner_id, { type: 'booking', title: `New booking at ${rt.hotel_name}`, body: `${d.guest_name} booked ${d.rooms} x ${rt.name} for ${nights} ${nights === 1 ? 'night' : 'nights'} from ${d.checkin}.`, link: `/host/bookings/${id}`, email: true, html: html(`${d.guest_name} just booked.`, facts) }),
  ]));
  return c.json({ id, ref }, 201);
});

bookings.get('/', async (c) => {
  const u = requireUser(c);
  const { results } = await c.env.DB.prepare(`SELECT ${BOOKING_LIST_COLS}, (SELECT COUNT(*) FROM reviews r WHERE r.booking_id = b.id) AS reviewed,
      (SELECT COUNT(*) FROM messages m WHERE m.booking_id = b.id AND m.sender_id != ? AND m.read_at IS NULL) AS unread
    FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.user_id = ? ORDER BY b.checkin DESC`).bind(u.id, u.id).all();
  return c.json(results);
});

bookings.get('/:id', async (c) => {
  const u = requireUser(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  const [payments, review] = await Promise.all([
    c.env.DB.prepare('SELECT id, kind, amount_cents, note, card_last4, created_at FROM payments WHERE booking_id = ? ORDER BY created_at').bind(b.id).all(),
    c.env.DB.prepare('SELECT rating, title, body, reply, created_at FROM reviews WHERE booking_id = ?').bind(b.id).first(),
  ]);
  const today = todayISO();
  return c.json({ ...b, payments: payments.results, review, cancel: b.status === 'confirmed' ? refundFor(b, today) : { allowed: false, refund_cents: 0, free: false },
    can_change: b.status === 'confirmed' && today < b.checkin, can_review: b.status === 'completed' && !review && b.user_id === u.id });
});

bookings.post('/:id/cancel', async (c) => {
  const u = requireUser(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  if (b.user_id !== u.id) throw new ApiError(403, 'FORBIDDEN', 'Only the guest can cancel here.');
  const { reason } = await body(c, cancelSchema);
  const r = refundFor(b, todayISO());
  if (b.status !== 'confirmed' || !r.allowed) throw conflict('This booking can no longer be cancelled online. Message the hotel instead.');
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE bookings SET status = 'cancelled', cancelled_by = 'guest', cancel_reason = ?, refund_cents = ?, updated_at = ? WHERE id = ? AND status = 'confirmed'").bind(reason ?? null, r.refund_cents, t, b.id),
    ...releaseRooms(c.env.DB, b.room_type_id, b.checkin, b.checkout, b.rooms),
    ...(r.refund_cents ? [c.env.DB.prepare('INSERT INTO payments (id, booking_id, user_id, kind, amount_cents, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(newId(), b.id, u.id, 'refund', r.refund_cents, 'Cancelled by guest', t)] : []),
  ]);
  await audit(c, u.id, 'booking_cancelled', b.id, { refund: r.refund_cents });
  c.executionCtx.waitUntil(Promise.all([
    notify(c.env, u.id, { type: 'booking', title: `Cancelled: ${b.hotel_name}`, body: `Booking ${b.ref} is cancelled. ${r.refund_cents ? `${usd(r.refund_cents)} is on its way back to your card.` : 'No refund was due under the hotel policy.'}`, link: tripLink(b), email: true }),
    notify(c.env, b.owner_id, { type: 'booking', title: `Cancelled booking at ${b.hotel_name}`, body: `${b.guest_name} cancelled ${b.ref} (${b.checkin} to ${b.checkout}). The rooms are open again.`, link: `/host/bookings/${b.id}` }),
  ]));
  return c.json({ refund_cents: r.refund_cents });
});

async function changeQuote(db: D1Database, b: Awaited<ReturnType<typeof loadBooking>>, d: { checkin: string; checkout: string; rooms: number; guests: number; room_type_id: string }) {
  checkDates(d.checkin, d.checkout);
  const rt = await db.prepare('SELECT id, name, price_cents, count, guests FROM room_types WHERE id = ? AND hotel_id = ? AND active = 1').bind(d.room_type_id, b.hotel_id)
    .first<{ id: string; name: string; price_cents: number; count: number; guests: number }>();
  if (!rt) throw notFound('That room');
  if (rt.guests * d.rooms < d.guests) throw new ApiError(422, 'VALIDATION', 'Too many guests for these rooms.', { guests: 'Too many guests for these rooms' });
  const q = quote(rt.price_cents, d.rooms, d.checkin, d.checkout, b.weekend_pct);
  return { rt, q, diff_cents: q.total_cents - b.total_cents };
}

bookings.post('/:id/change-quote', async (c) => {
  const u = requireUser(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  const d = await body(c, changeSchema);
  const { rt, q, diff_cents } = await changeQuote(c.env.DB, b, d);
  return c.json({ room_name: rt.name, quote: q, diff_cents });
});

bookings.post('/:id/change', async (c) => {
  const u = requireUser(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  if (b.user_id !== u.id) throw new ApiError(403, 'FORBIDDEN', 'Only the guest can change this booking.');
  if (b.status !== 'confirmed' || todayISO() >= b.checkin) throw conflict('This booking can no longer be changed online. Message the hotel instead.');
  const d = await body(c, changeSchema);
  const { rt, q, diff_cents } = await changeQuote(c.env.DB, b, d);
  const t = now();
  try {
    await c.env.DB.batch([
      ...releaseRooms(c.env.DB, b.room_type_id, b.checkin, b.checkout, b.rooms),
      ...holdRooms(c.env.DB, rt.id, rt.count, d.checkin, d.checkout, d.rooms),
      c.env.DB.prepare(`UPDATE bookings SET room_type_id = ?, room_name = ?, checkin = ?, checkout = ?, nights = ?, rooms = ?, guests = ?, room_cents = ?, discount_cents = 0,
          fee_cents = ?, tax_cents = ?, total_cents = ?, reminder_sent_at = NULL, updated_at = ? WHERE id = ? AND status = 'confirmed'`)
        .bind(rt.id, rt.name, d.checkin, d.checkout, nightsBetween(d.checkin, d.checkout), d.rooms, d.guests, q.room_cents, q.fee_cents, q.tax_cents, q.total_cents, t, b.id),
      ...(diff_cents ? [c.env.DB.prepare('INSERT INTO payments (id, booking_id, user_id, kind, amount_cents, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(newId(), b.id, u.id, diff_cents > 0 ? 'charge' : 'refund', Math.abs(diff_cents), 'Booking changed', t)] : []),
    ]);
  } catch (e) {
    if (isSoldOut(e)) throw soldOut();
    throw e;
  }
  await audit(c, u.id, 'booking_changed', b.id, { from: [b.checkin, b.checkout, b.rooms], to: [d.checkin, d.checkout, d.rooms], diff: diff_cents });
  const facts = { ref: b.ref, hotel_name: b.hotel_name, room_name: rt.name, checkin: d.checkin, checkout: d.checkout, nights: q.nights, rooms: d.rooms, guests: d.guests, total_cents: q.total_cents };
  const money = diff_cents > 0 ? `We charged ${usd(diff_cents)} more.` : diff_cents < 0 ? `${usd(-diff_cents)} is on its way back to your card.` : 'The price did not change.';
  c.executionCtx.waitUntil(Promise.all([
    notify(c.env, u.id, { type: 'booking', title: `Changed: ${b.hotel_name}`, body: `Booking ${b.ref} now runs ${d.checkin} to ${d.checkout}. ${money}`, link: tripLink(b), email: true, html: html(`Your booking is updated. ${money}`, facts) }),
    notify(c.env, b.owner_id, { type: 'booking', title: `Booking changed at ${b.hotel_name}`, body: `${b.guest_name} moved ${b.ref} to ${d.checkin} to ${d.checkout}, ${d.rooms} x ${rt.name}.`, link: `/host/bookings/${b.id}` }),
  ]));
  return c.json({ diff_cents });
});

bookings.post('/:id/review', async (c) => {
  const u = requireUser(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  if (b.user_id !== u.id || b.status !== 'completed') throw conflict('You can review a stay after you check out.');
  const d = await body(c, reviewSchema);
  const r = await c.env.DB.prepare('INSERT INTO reviews (id, booking_id, hotel_id, user_id, rating, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(booking_id) DO NOTHING')
    .bind(newId(), b.id, b.hotel_id, u.id, d.rating, d.title, d.body, now()).run();
  if (!r.meta.changes) throw conflict('You already reviewed this stay.');
  c.executionCtx.waitUntil(notify(c.env, b.owner_id, { type: 'review', title: `New ${d.rating} star review for ${b.hotel_name}`, body: `"${d.title}" from ${u.first_name}. You can reply from your reviews page.`, link: '/host/reviews' }));
  return c.body(null, 201);
});

bookings.get('/:id/messages', async (c) => {
  const u = requireUser(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  await c.env.DB.prepare('UPDATE messages SET read_at = ? WHERE booking_id = ? AND sender_id != ? AND read_at IS NULL').bind(now(), b.id, u.id).run();
  const { results } = await c.env.DB.prepare(`SELECT m.id, m.body, m.created_at, m.sender_id, u.first_name, CASE WHEN m.sender_id = ? THEN 'hotel' ELSE 'guest' END AS side
    FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.booking_id = ? ORDER BY m.created_at`).bind(b.owner_id, b.id).all();
  return c.json(results);
});

bookings.post('/:id/messages', async (c) => {
  const u = requireUser(c);
  await rateLimit(c, 'message', 30, 15 * 60_000, u.id);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  if (u.id !== b.user_id && u.id !== b.owner_id) throw new ApiError(403, 'FORBIDDEN', 'Only the guest and the hotel can message here.');
  const d = await body(c, messageSchema);
  await c.env.DB.prepare('INSERT INTO messages (id, booking_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), b.id, u.id, d.body, now()).run();
  const toGuest = u.id === b.owner_id;
  c.executionCtx.waitUntil(notify(c.env, toGuest ? b.user_id : b.owner_id, {
    type: 'message', title: toGuest ? `Message from ${b.hotel_name}` : `Message from ${b.guest_name}`, body: d.body.slice(0, 140),
    link: toGuest ? `${tripLink(b)}#messages` : `/host/bookings/${b.id}#messages`, email: toGuest,
  }));
  return c.body(null, 201);
});
