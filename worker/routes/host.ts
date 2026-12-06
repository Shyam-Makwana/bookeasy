import { Hono } from 'hono';
import { addDays, hotelSchema, LIMITS, ownerCancelSchema, replySchema, roomTypeSchema, todayISO } from '../../shared/schema';
import type { App, Ctx } from '../env';
import { audit, requireUser } from '../lib/auth';
import { BOOKING_LIST_COLS, html, loadBooking, tripLink, usd } from '../lib/booking';
import { newId } from '../lib/crypto';
import { ApiError, body, conflict, notFound, now } from '../lib/http';
import { isSoldOut, releaseRooms } from '../lib/inventory';
import { notify } from '../lib/notify';

export const host = new Hono<App>();
const owner = (c: Ctx) => requireUser(c, ['owner', 'admin']);

async function myHotel(c: Ctx, id: string) {
  const u = owner(c);
  const h = await c.env.DB.prepare('SELECT * FROM hotels WHERE id = ?').bind(id).first<{ id: string; owner_id: string; status: string; name: string }>();
  if (!h || (h.owner_id !== u.id && u.role !== 'admin')) throw notFound('That listing');
  return { u, h };
}

host.get('/overview', async (c) => {
  const u = owner(c);
  const db = c.env.DB, today = todayISO();
  const { results: hotels } = await db.prepare(`SELECT h.id, h.name, h.status, h.look, (SELECT COALESCE(SUM(count), 0) FROM room_types WHERE hotel_id = h.id AND active = 1) AS rooms,
      (SELECT id FROM photos p WHERE p.hotel_id = h.id ORDER BY position LIMIT 1) AS photo,
      (SELECT ROUND(AVG(rating), 1) FROM reviews r WHERE r.hotel_id = h.id AND r.hidden = 0) AS rating FROM hotels h WHERE h.owner_id = ? ORDER BY h.created_at`)
    .bind(u.id).all<{ id: string; name: string; status: string; rooms: number }>();
  const ids = hotels.map((h) => h.id);
  const ph = ids.map(() => '?').join(',') || "''";
  const end = addDays(today, 14);
  const [nights, money, arrivals, departures, inHouse, unread, monthly] = await Promise.all([
    db.prepare(`SELECT rt.hotel_id, rn.night, SUM(rn.booked) AS booked FROM room_nights rn JOIN room_types rt ON rt.id = rn.room_type_id
      WHERE rt.hotel_id IN (${ph}) AND rn.night >= ? AND rn.night < ? GROUP BY 1, 2`).bind(...ids, today, end).all<{ hotel_id: string; night: string; booked: number }>(),
    db.prepare(`SELECT COALESCE(SUM(CASE WHEN checkin >= ? THEN total_cents - refund_cents - fee_cents END), 0) AS month_cents,
      COALESCE(SUM(CASE WHEN status IN ('confirmed') AND checkin >= ? THEN total_cents - fee_cents END), 0) AS upcoming_cents,
      COUNT(CASE WHEN status = 'confirmed' AND checkin >= ? THEN 1 END) AS upcoming FROM bookings WHERE hotel_id IN (${ph})`)
      .bind(today.slice(0, 8) + '01', today, today, ...ids).first(),
    db.prepare(`SELECT ${BOOKING_LIST_COLS} FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.hotel_id IN (${ph}) AND b.checkin = ? AND b.status IN ('confirmed', 'checked_in') ORDER BY b.guest_name`).bind(...ids, today).all(),
    db.prepare(`SELECT ${BOOKING_LIST_COLS} FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.hotel_id IN (${ph}) AND b.checkout = ? AND b.status IN ('checked_in', 'confirmed') ORDER BY b.guest_name`).bind(...ids, today).all(),
    db.prepare(`SELECT COUNT(*) AS n FROM bookings WHERE hotel_id IN (${ph}) AND status = 'checked_in'`).bind(...ids).first<{ n: number }>(),
    db.prepare(`SELECT COUNT(*) AS n FROM messages m JOIN bookings b ON b.id = m.booking_id WHERE b.hotel_id IN (${ph}) AND m.sender_id != ? AND m.read_at IS NULL`).bind(...ids, u.id).first<{ n: number }>(),
    db.prepare(`SELECT substr(checkin, 1, 7) AS month, SUM(total_cents - refund_cents - fee_cents) AS cents FROM bookings WHERE hotel_id IN (${ph}) AND checkin >= ? AND checkin < ? GROUP BY 1`)
      .bind(...ids, addDays(today, -335).slice(0, 8) + '01', addDays(today, 60)).all<{ month: string; cents: number }>(),
  ]);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const occupancy = hotels.filter((h) => h.status === 'live').map((h) => ({
    id: h.id, name: h.name, rooms: h.rooms,
    days: days.map((d) => ({ night: d, booked: nights.results.find((n) => n.hotel_id === h.id && n.night === d)?.booked ?? 0 })),
  }));
  const start = new Date(today + 'T00:00:00Z'); start.setUTCDate(1); start.setUTCMonth(start.getUTCMonth() - 10);
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(start); d.setUTCMonth(start.getUTCMonth() + i); const k = d.toISOString().slice(0, 7); return { month: k, cents: monthly.results.find((m) => m.month === k)?.cents ?? 0 }; });
  return c.json({ hotels, occupancy, ...money, arrivals: arrivals.results, departures: departures.results, in_house: inHouse?.n ?? 0, unread: unread?.n ?? 0, months });
});

host.get('/hotels', async (c) => {
  const u = owner(c);
  const { results } = await c.env.DB.prepare(`SELECT h.id, h.name, h.city, h.state, h.status, h.review_note, h.look, h.stars, h.kind,
      (SELECT id FROM photos p WHERE p.hotel_id = h.id ORDER BY position LIMIT 1) AS photo,
      (SELECT COUNT(*) FROM room_types WHERE hotel_id = h.id AND active = 1) AS room_types,
      (SELECT COALESCE(SUM(count), 0) FROM room_types WHERE hotel_id = h.id AND active = 1) AS rooms,
      (SELECT MIN(price_cents) FROM room_types WHERE hotel_id = h.id AND active = 1) AS from_cents,
      (SELECT COUNT(*) FROM bookings b WHERE b.hotel_id = h.id AND b.status = 'confirmed' AND b.checkin >= ?) AS upcoming
    FROM hotels h WHERE h.owner_id = ? ORDER BY h.created_at`).bind(todayISO(), u.id).all();
  return c.json(results);
});

host.post('/hotels', async (c) => {
  const u = owner(c);
  const d = await body(c, hotelSchema);
  const id = newId(), t = now();
  await c.env.DB.prepare(`INSERT INTO hotels (id, owner_id, name, kind, stars, description, address, neighborhood, city, state, zip, phone, amenities, policy, weekend_pct, checkin_time, checkout_time, status, look, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`)
    .bind(id, u.id, d.name, d.kind, d.stars, d.description, d.address, d.neighborhood, d.city, d.state, d.zip, d.phone, JSON.stringify(d.amenities), d.policy, d.weekend_pct, d.checkin_time, d.checkout_time, Math.floor(Math.random() * 8), t, t).run();
  await audit(c, u.id, 'hotel_created', id, { name: d.name });
  return c.json({ id }, 201);
});

host.get('/hotels/:id', async (c) => {
  const { h } = await myHotel(c, c.req.param('id'));
  const [rooms, photos] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM room_types WHERE hotel_id = ? ORDER BY active DESC, position, price_cents').bind(h.id).all(),
    c.env.DB.prepare('SELECT id FROM photos WHERE hotel_id = ? ORDER BY position').bind(h.id).all<{ id: string }>(),
  ]);
  return c.json({ ...h, amenities: JSON.parse((h as unknown as { amenities: string }).amenities), rooms: rooms.results, photos: photos.results.map((p) => p.id) });
});

host.put('/hotels/:id', async (c) => {
  const { u, h } = await myHotel(c, c.req.param('id'));
  const d = await body(c, hotelSchema);
  const status = h.status === 'rejected' ? 'pending' : h.status;
  await c.env.DB.prepare(`UPDATE hotels SET name = ?, kind = ?, stars = ?, description = ?, address = ?, neighborhood = ?, city = ?, state = ?, zip = ?, phone = ?, amenities = ?, policy = ?,
      weekend_pct = ?, checkin_time = ?, checkout_time = ?, status = ?, updated_at = ? WHERE id = ?`)
    .bind(d.name, d.kind, d.stars, d.description, d.address, d.neighborhood, d.city, d.state, d.zip, d.phone, JSON.stringify(d.amenities), d.policy, d.weekend_pct, d.checkin_time, d.checkout_time, status, now(), h.id).run();
  await audit(c, u.id, 'hotel_updated', h.id);
  return c.json({ status });
});

// Owners can pause a live listing (hidden from search) and bring it back.
host.post('/hotels/:id/:action{pause|resume}', async (c) => {
  const { u, h } = await myHotel(c, c.req.param('id'));
  const pause = c.req.param('action') === 'pause';
  if (h.status !== (pause ? 'live' : 'paused')) throw conflict(pause ? 'Only live listings can be paused.' : 'This listing is not paused.');
  await c.env.DB.prepare('UPDATE hotels SET status = ?, updated_at = ? WHERE id = ?').bind(pause ? 'paused' : 'live', now(), h.id).run();
  await audit(c, u.id, pause ? 'hotel_paused' : 'hotel_resumed', h.id);
  return c.body(null, 204);
});

host.post('/hotels/:id/rooms', async (c) => {
  const { u, h } = await myHotel(c, c.req.param('id'));
  const d = await body(c, roomTypeSchema);
  const id = newId();
  await c.env.DB.prepare(`INSERT INTO room_types (id, hotel_id, name, description, price_cents, count, beds, bed_type, guests, size_sqft, bathrooms, breakfast, position, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COUNT(*) FROM room_types WHERE hotel_id = ?), ?)`)
    .bind(id, h.id, d.name, d.description, d.price, d.count, d.beds, d.bed_type, d.guests, d.size_sqft, d.bathrooms, d.breakfast ? 1 : 0, h.id, now()).run();
  await audit(c, u.id, 'room_type_created', id, { hotel: h.id });
  return c.json({ id }, 201);
});

host.put('/hotels/:id/rooms/:rid', async (c) => {
  const { u, h } = await myHotel(c, c.req.param('id'));
  const d = await body(c, roomTypeSchema);
  const rid = c.req.param('rid');
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE room_types SET name = ?, description = ?, price_cents = ?, count = ?, beds = ?, bed_type = ?, guests = ?, size_sqft = ?, bathrooms = ?, breakfast = ?, active = ?
        WHERE id = ? AND hotel_id = ?`).bind(d.name, d.description, d.price, d.count, d.beds, d.bed_type, d.guests, d.size_sqft, d.bathrooms, d.breakfast ? 1 : 0, d.active ? 1 : 0, rid, h.id),
      c.env.DB.prepare('UPDATE room_nights SET capacity = ? WHERE room_type_id = ? AND night >= ?').bind(d.count, rid, todayISO()),
    ]);
  } catch (e) {
    if (isSoldOut(e)) throw new ApiError(409, 'TOO_FEW', 'More rooms than that are already booked on some nights. Keep the number higher or cancel those bookings first.', { count: 'More rooms are already booked on some nights' });
    throw e;
  }
  await audit(c, u.id, 'room_type_updated', rid, { hotel: h.id });
  return c.body(null, 204);
});

host.post('/hotels/:id/photos', async (c) => {
  const { u, h } = await myHotel(c, c.req.param('id'));
  const { data } = await c.req.json<{ data?: string }>().catch(() => ({ data: undefined }));
  const m = data?.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new ApiError(422, 'VALIDATION', 'Upload a JPG, PNG or WebP image.');
  const bytes = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
  if (bytes.length > LIMITS.maxPhotoBytes) throw new ApiError(413, 'TOO_BIG', 'That photo is too big. Use one under 1.5 MB.');
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE hotel_id = ?').bind(h.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= LIMITS.maxPhotos) throw conflict(`A listing can have up to ${LIMITS.maxPhotos} photos. Remove one first.`);
  const id = newId();
  await c.env.DB.prepare('INSERT INTO photos (id, hotel_id, mime, data, position, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, h.id, m[1], bytes, count?.n ?? 0, now()).run();
  await audit(c, u.id, 'photo_added', h.id);
  return c.json({ id }, 201);
});

host.delete('/hotels/:id/photos/:pid', async (c) => {
  const { h } = await myHotel(c, c.req.param('id'));
  await c.env.DB.prepare('DELETE FROM photos WHERE id = ? AND hotel_id = ?').bind(c.req.param('pid'), h.id).run();
  return c.body(null, 204);
});

host.post('/hotels/:id/photos/:pid/cover', async (c) => {
  const { h } = await myHotel(c, c.req.param('id'));
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE photos SET position = position + 1 WHERE hotel_id = ?').bind(h.id),
    c.env.DB.prepare('UPDATE photos SET position = 0 WHERE id = ? AND hotel_id = ?').bind(c.req.param('pid'), h.id),
  ]);
  return c.body(null, 204);
});

host.get('/bookings', async (c) => {
  const u = owner(c);
  const q = c.req.query();
  const today = todayISO();
  const where: Record<string, string> = {
    upcoming: `b.status = 'confirmed' AND b.checkin >= '${today}'`, in_house: `b.status = 'checked_in' OR (b.status = 'confirmed' AND b.checkin < '${today}' AND b.checkout > '${today}')`,
    past: `b.status = 'completed' OR (b.status IN ('confirmed', 'checked_in') AND b.checkout <= '${today}')`, cancelled: `b.status = 'cancelled'`,
  };
  const args: unknown[] = [u.id];
  let sql = `SELECT ${BOOKING_LIST_COLS}, (SELECT COUNT(*) FROM messages m WHERE m.booking_id = b.id AND m.sender_id != ? AND m.read_at IS NULL) AS unread
    FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE h.owner_id = ? AND (${where[q.tab] ?? where.upcoming})`;
  args.push(u.id);
  if (q.hotel) { sql += ' AND b.hotel_id = ?'; args.push(q.hotel); }
  if (q.q) { sql += ' AND (b.guest_name LIKE ? OR b.ref LIKE ?)'; args.push(`%${q.q}%`, `%${q.q.toUpperCase()}%`); }
  sql += q.tab === 'past' || q.tab === 'cancelled' ? ' ORDER BY b.checkin DESC LIMIT 100' : ' ORDER BY b.checkin LIMIT 100';
  const { results } = await c.env.DB.prepare(sql).bind(...args).all();
  return c.json(results);
});

host.get('/bookings/:id', async (c) => {
  const u = owner(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  const payments = await c.env.DB.prepare('SELECT id, kind, amount_cents, note, created_at FROM payments WHERE booking_id = ? ORDER BY created_at').bind(b.id).all();
  const today = todayISO();
  return c.json({ ...b, payments: payments.results, can_check_in: b.status === 'confirmed' && today >= b.checkin && today < b.checkout, can_cancel: b.status === 'confirmed' });
});

host.post('/bookings/:id/check-in', async (c) => {
  const u = owner(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  const today = todayISO();
  if (b.status !== 'confirmed' || today < b.checkin || today >= b.checkout) throw conflict('Guests can be checked in on their stay dates only.');
  await c.env.DB.prepare("UPDATE bookings SET status = 'checked_in', updated_at = ? WHERE id = ?").bind(now(), b.id).run();
  await audit(c, u.id, 'guest_checked_in', b.id);
  c.executionCtx.waitUntil(notify(c.env, b.user_id, { type: 'booking', title: `Welcome to ${b.hotel_name}`, body: `You are checked in. Check out is ${b.checkout_time} on ${b.checkout}. Message the front desk here any time.`, link: tripLink(b) }));
  return c.body(null, 204);
});

host.post('/bookings/:id/cancel', async (c) => {
  const u = owner(c);
  const b = await loadBooking(c.env.DB, c.req.param('id'), u);
  if (b.status !== 'confirmed') throw conflict('Only confirmed bookings can be cancelled.');
  const { reason } = await body(c, ownerCancelSchema);
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE bookings SET status = 'cancelled', cancelled_by = 'hotel', cancel_reason = ?, refund_cents = total_cents, updated_at = ? WHERE id = ?").bind(reason, t, b.id),
    ...releaseRooms(c.env.DB, b.room_type_id, b.checkin, b.checkout, b.rooms),
    c.env.DB.prepare('INSERT INTO payments (id, booking_id, user_id, kind, amount_cents, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(newId(), b.id, b.user_id, 'refund', b.total_cents, 'Cancelled by hotel', t),
  ]);
  await audit(c, u.id, 'booking_cancelled_by_hotel', b.id, { reason });
  c.executionCtx.waitUntil(notify(c.env, b.user_id, {
    type: 'booking', title: `${b.hotel_name} cancelled your booking`, link: tripLink(b), email: true,
    body: `Booking ${b.ref} was cancelled by the hotel: ${reason}. You get a full refund of ${usd(b.total_cents)}.`,
    html: html(`The hotel cancelled this booking: ${reason}. You get a full refund of ${usd(b.total_cents)}. We are sorry for the trouble.`, b),
  }));
  return c.body(null, 204);
});

host.get('/reviews', async (c) => {
  const u = owner(c);
  const { results } = await c.env.DB.prepare(`SELECT r.id, r.rating, r.title, r.body, r.reply, r.replied_at, r.hidden, r.created_at, h.name AS hotel_name, h.id AS hotel_id, us.first_name, b.room_name
    FROM reviews r JOIN hotels h ON h.id = r.hotel_id JOIN users us ON us.id = r.user_id JOIN bookings b ON b.id = r.booking_id WHERE h.owner_id = ? ORDER BY r.reply IS NOT NULL, r.created_at DESC`).bind(u.id).all();
  return c.json(results);
});

host.post('/reviews/:id/reply', async (c) => {
  const u = owner(c);
  const d = await body(c, replySchema);
  const r = await c.env.DB.prepare('UPDATE reviews SET reply = ?, replied_at = ? WHERE id = ? AND hotel_id IN (SELECT id FROM hotels WHERE owner_id = ?)').bind(d.reply, now(), c.req.param('id'), u.id).run();
  if (!r.meta.changes) throw notFound('That review');
  return c.body(null, 204);
});
