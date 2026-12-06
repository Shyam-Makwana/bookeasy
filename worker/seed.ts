import { addDays, quote, todayISO } from '../shared/schema';
import type { Env } from './env';
import { hashPassword, newId, randomToken } from './lib/crypto';
import { makeRef } from './lib/booking';
import { DEMO, GUESTS, HOTELS, OWNERS, REVIEWS, type SeedHotel } from './seed-data';

export const DEMO_EMAILS = { guest: DEMO.guest.email, owner: DEMO.owner.email, admin: DEMO.admin.email } as const;
const DAY = 86400_000;

// Small seeded random so every reset builds the same story.
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function ensureDemo(env: Env) {
  const row = await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(DEMO.guest.id).first();
  if (!row) await seedDemo(env);
}

export async function seedDemo(env: Env) {
  const db = env.DB;
  const t = Date.now(), today = todayISO(), rand = rng(42);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const hash = await hashPassword(randomToken());
  const people = [
    ...Object.values(DEMO).map((u) => ({ ...u })),
    ...OWNERS.map((o) => ({ ...o, role: 'owner', city: null as string | null })),
    ...GUESTS.map((g) => ({ ...g, role: 'guest' })),
  ];
  const ids = people.map((p) => p.id);
  const inIds = ids.map(() => '?').join(',');
  const seedHotelIds = HOTELS.map((h) => h.id);
  const inHotels = seedHotelIds.map(() => '?').join(',');
  const s: D1PreparedStatement[] = [];
  const q = (sql: string, ...args: unknown[]) => s.push(db.prepare(sql).bind(...args));

  q(`DELETE FROM bookings WHERE user_id IN (${inIds})`, ...ids);
  q(`DELETE FROM bookings WHERE hotel_id IN (SELECT id FROM hotels WHERE owner_id IN (${inIds}) AND id NOT IN (${inHotels}))`, ...ids, ...seedHotelIds);
  q(`DELETE FROM hotels WHERE owner_id IN (${inIds}) AND id NOT IN (${inHotels})`, ...ids, ...seedHotelIds);
  for (const tbl of ['notifications', 'sessions', 'favorites', 'codes', 'password_resets']) q(`DELETE FROM ${tbl} WHERE user_id IN (${inIds})`, ...ids);
  q(`DELETE FROM audit WHERE actor_id IN (${inIds})`, ...ids);
  q(`DELETE FROM photos WHERE hotel_id IN (${inHotels})`, ...seedHotelIds);
  q(`UPDATE room_types SET active = 0 WHERE hotel_id IN (${inHotels})`, ...seedHotelIds);

  for (const p of people) {
    q(`INSERT INTO users (id, email, password_hash, role, first_name, last_name, city, status, email_verified, newsletter, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 1, 0, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET email = excluded.email, role = excluded.role, first_name = excluded.first_name, last_name = excluded.last_name, city = excluded.city,
         phone = NULL, status = 'active', failed_logins = 0, locked_until = NULL, newsletter = 0, updated_at = excluded.updated_at`,
      p.id, p.email, hash, p.role, p.first, p.last, p.city, t - 400 * DAY, t);
  }

  for (const h of HOTELS) {
    q(`INSERT INTO hotels (id, owner_id, name, kind, stars, description, address, neighborhood, city, state, zip, phone, amenities, policy, weekend_pct, status, review_note, look, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET owner_id = excluded.owner_id, name = excluded.name, kind = excluded.kind, stars = excluded.stars, description = excluded.description,
         address = excluded.address, neighborhood = excluded.neighborhood, city = excluded.city, state = excluded.state, zip = excluded.zip, phone = excluded.phone,
         amenities = excluded.amenities, policy = excluded.policy, weekend_pct = excluded.weekend_pct, checkin_time = '15:00', checkout_time = '11:00',
         status = excluded.status, review_note = NULL, look = excluded.look, updated_at = excluded.updated_at`,
      h.id, h.owner, h.name, h.kind, h.stars, h.description, h.address, h.hood, h.city, h.state, h.zip, h.phone, JSON.stringify(h.amenities), h.policy, h.weekend, h.status, h.look,
      h.status === 'pending' ? t - 2 * DAY : t - 380 * DAY, h.status === 'pending' ? t - 2 * DAY : t);
    h.rooms.forEach(([name, price, count, guests, beds, bed, sqft, breakfast, description], i) => {
      q(`INSERT INTO room_types (id, hotel_id, name, description, price_cents, count, beds, bed_type, guests, size_sqft, bathrooms, breakfast, active, position, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, price_cents = excluded.price_cents, count = excluded.count, beds = excluded.beds,
           bed_type = excluded.bed_type, guests = excluded.guests, size_sqft = excluded.size_sqft, breakfast = excluded.breakfast, active = 1, position = excluded.position`,
        `${h.id}-r${i}`, h.id, name, description, price * 100, count, beds, bed, guests, sqft, breakfast ? 1 : 0, i, t);
    });
  }

  let reviewIdx = 0;
  const book = (o: { h: SeedHotel; guest: { id: string; first: string; last: string; email: string }; checkin: string; nights: number; room?: number; rooms?: number; guests?: number;
    status: 'confirmed' | 'checked_in' | 'completed' | 'cancelled'; review?: boolean; promo?: string; cancelled?: 'guest' | 'hotel' }) => {
    const ri = o.room ?? 0, r = o.h.rooms[ri], rooms = o.rooms ?? 1, checkout = addDays(o.checkin, o.nights);
    const qt = quote(r[1] * 100, rooms, o.checkin, checkout, o.h.weekend, o.promo ? Math.round(r[1] * 100 * o.nights * rooms * 0.1) : 0);
    const id = newId(), ref = makeRef();
    const created = Math.min(t - DAY, Date.parse(o.checkin + 'T12:00:00Z') - Math.floor(5 + rand() * 30) * DAY);
    const refund = o.status === 'cancelled' ? qt.total_cents : 0;
    q(`INSERT INTO bookings (id, ref, hotel_id, room_type_id, room_name, user_id, checkin, checkout, nights, rooms, guests, guest_name, guest_email, guest_phone,
        billing_address, billing_city, billing_state, billing_zip, policy, promo_code, room_cents, discount_cents, fee_cents, tax_cents, total_cents, status, cancelled_by, refund_cents,
        reminder_sent_at, review_asked_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '18 Maple Street', 'Bloomington', 'IN', '47401', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, ref, o.h.id, `${o.h.id}-r${ri}`, r[0], o.guest.id, o.checkin, checkout, o.nights, rooms, o.guests ?? Math.min(2, r[3] * rooms), `${o.guest.first} ${o.guest.last}`, o.guest.email,
      '8125550100', o.h.policy, o.promo ?? null, qt.room_cents, qt.discount_cents, qt.fee_cents, qt.tax_cents, qt.total_cents, o.status, o.cancelled ?? null, refund,
      o.checkin <= addDays(today, 2) ? t : null, o.status === 'completed' ? t : null, created, created);
    q("INSERT INTO payments (id, booking_id, user_id, kind, amount_cents, note, created_at) VALUES (?, ?, ?, 'charge', ?, 'Booking paid', ?)", newId(), id, o.guest.id, qt.total_cents, created);
    if (refund) q("INSERT INTO payments (id, booking_id, user_id, kind, amount_cents, note, created_at) VALUES (?, ?, ?, 'refund', ?, ?, ?)", newId(), id, o.guest.id, refund, o.cancelled === 'hotel' ? 'Cancelled by hotel' : 'Cancelled by guest', created + DAY);
    if (o.review) {
      const [rating, title, body] = REVIEWS[reviewIdx++ % REVIEWS.length];
      const when = Date.parse(checkout + 'T18:00:00Z') + DAY;
      q('INSERT INTO reviews (id, booking_id, hotel_id, user_id, rating, title, body, reply, replied_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        newId(), id, o.h.id, o.guest.id, rating, title, body, rating < 4 && rand() > 0.3 ? 'Thank you for the honest note. We have passed it to the team and fixed what we could.' : null, rating < 4 ? when + DAY : null, when);
    }
    return { id, ref };
  };
  const H = Object.fromEntries(HOTELS.map((h) => [h.id, h]));
  const maya = { id: DEMO.guest.id, first: DEMO.guest.first, last: DEMO.guest.last, email: DEMO.guest.email };

  // Past stays with reviews so every live hotel has a rating.
  for (const h of HOTELS.filter((x) => x.status === 'live')) {
    const n = h.owner === DEMO.owner.id ? 9 : 3 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) book({ h, guest: pick(GUESTS), checkin: addDays(today, -Math.floor(12 + rand() * 320)), nights: 1 + Math.floor(rand() * 4), status: 'completed', review: rand() > 0.25 });
  }

  // The owner's live calendar: arrivals today, guests in house, upcoming stays.
  const g = (i: number) => GUESTS[i];
  const arrive = book({ h: H['h-sample-gates'], guest: g(0), checkin: today, nights: 2, status: 'confirmed' });
  book({ h: H['h-mass-ave'], guest: g(1), checkin: today, nights: 3, room: 1, status: 'confirmed', guests: 3 });
  book({ h: H['h-monroe-lake'], guest: g(2), checkin: addDays(today, -2), nights: 2, status: 'checked_in' });
  book({ h: H['h-monroe-lake'], guest: g(3), checkin: addDays(today, -1), nights: 3, room: 1, status: 'checked_in', guests: 5 });
  book({ h: H['h-sample-gates'], guest: g(4), checkin: addDays(today, -1), nights: 2, status: 'checked_in' });
  const upcoming = [
    book({ h: H['h-sample-gates'], guest: g(5), checkin: addDays(today, 3), nights: 2, room: 1, status: 'confirmed', guests: 4 }),
    book({ h: H['h-monroe-lake'], guest: g(6), checkin: addDays(today, 5), nights: 4, status: 'confirmed' }),
    book({ h: H['h-mass-ave'], guest: g(7), checkin: addDays(today, 6), nights: 2, status: 'confirmed', rooms: 2, guests: 4 }),
    book({ h: H['h-monroe-lake'], guest: g(8), checkin: addDays(today, 9), nights: 3, room: 1, status: 'confirmed', guests: 6 }),
    book({ h: H['h-sample-gates'], guest: g(9), checkin: addDays(today, 12), nights: 1, status: 'confirmed' }),
    book({ h: H['h-mass-ave'], guest: g(10), checkin: addDays(today, 18), nights: 2, status: 'confirmed' }),
  ];
  book({ h: H['h-mass-ave'], guest: g(11), checkin: addDays(today, 8), nights: 2, status: 'cancelled', cancelled: 'guest' });

  // Maya's trips.
  const soon = book({ h: H['h-lakeshore'], guest: maya, checkin: addDays(today, 2), nights: 3, status: 'confirmed', promo: 'WELCOME10' });
  const later = book({ h: H['h-mission-street'], guest: maya, checkin: addDays(today, 24), nights: 4, room: 1, status: 'confirmed', guests: 3 });
  book({ h: H['h-beacon-hill'], guest: maya, checkin: addDays(today, -64), nights: 2, room: 1, status: 'completed', review: true });
  const toReview = book({ h: H['h-monroe-lake'], guest: maya, checkin: addDays(today, -20), nights: 2, status: 'completed' });
  book({ h: H['h-south-congress'], guest: maya, checkin: addDays(today, -150), nights: 3, status: 'completed' });
  book({ h: H['h-pike-place'], guest: maya, checkin: addDays(today, -110), nights: 2, status: 'completed', review: true });
  book({ h: H['h-capitol-hill'], guest: maya, checkin: addDays(today, 40), nights: 2, status: 'cancelled', cancelled: 'guest' });

  const msg = (booking: string, from: string, body: string, ago: number, read: boolean) =>
    q('INSERT INTO messages (id, booking_id, sender_id, body, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?)', newId(), booking, from, body, read ? t - ago + 60_000 : null, t - ago);
  msg(soon.id, maya.id, 'Hi! We land at O\'Hare around 1pm. Is there any chance of an early check in?', 26 * 3600_000, true);
  msg(soon.id, 'demo-owner-marcus', 'Hi Maya, we will do our best. Leave your bags with us anytime and we will text you when the room is ready.', 20 * 3600_000, false);
  msg(upcoming[0].id, g(5).id, 'Hello, could we get a crib in the room? Our youngest is 1.', 5 * 3600_000, false);
  msg(arrive.id, g(0).id, 'Running a little late, should be there by 9pm. Thanks!', 2 * 3600_000, false);

  const note = (user: string, type: string, title: string, body: string, link: string | null, ago: number, read = false) =>
    q('INSERT INTO notifications (id, user_id, type, title, body, link, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', newId(), user, type, title, body, link, read ? t - ago : null, t - ago);
  note(maya.id, 'message', 'Message from Lakeshore Grand', 'Hi Maya, we will do our best. Leave your bags with us anytime...', `/trips/${soon.id}#messages`, 20 * 3600_000);
  note(maya.id, 'reminder', 'Your trip to Chicago is in 2 days', 'Lakeshore Grand is expecting you. Check in from 3pm.', `/trips/${soon.id}`, 3 * 3600_000);
  note(maya.id, 'review', 'How was Monroe Lake Lodge?', 'Tell other travelers about your stay. It takes a minute.', `/trips/${toReview.id}`, 17 * DAY, true);
  note(maya.id, 'booking', 'Booked: Mission Street Stay', `Your booking ${later.ref} is confirmed.`, `/trips/${later.id}`, 9 * DAY, true);
  note(DEMO.owner.id, 'message', 'Message from Chloe Bennett', 'Hello, could we get a crib in the room? Our youngest is 1.', `/host/bookings/${upcoming[0].id}#messages`, 5 * 3600_000);
  note(DEMO.owner.id, 'booking', 'New booking at The Mass Ave Hotel', 'Ethan Clarke booked 1 x King room for 2 nights.', `/host/bookings/${upcoming[5].id}`, DAY);
  note(DEMO.owner.id, 'listing', 'Kirkwood Suites is waiting for review', 'We usually review new listings within a day.', '/host/listings/h-kirkwood-suites', 2 * DAY, true);
  note(DEMO.admin.id, 'listing', '2 listings are waiting for review', 'Kirkwood Suites and Fremont Bridge Inn were submitted this week.', '/admin/listings', 2 * DAY);

  for (const hid of ['h-lakeshore', 'h-west-village', 'h-nob-hill']) q('INSERT INTO favorites (user_id, hotel_id, created_at) VALUES (?, ?, ?)', maya.id, hid, t - 30 * DAY);

  const audit = (actor: string, action: string, target: string, ago: number) => q('INSERT INTO audit (id, actor_id, action, target, created_at) VALUES (?, ?, ?, ?, ?)', newId(), actor, action, target, t - ago);
  audit(DEMO.admin.id, 'hotel_approve', 'h-capitol-hill', 40 * DAY);
  audit(DEMO.owner.id, 'hotel_created', 'h-kirkwood-suites', 2 * DAY);
  audit('demo-owner-grace', 'hotel_created', 'h-fremont-bridge', 3 * DAY);
  audit(DEMO.admin.id, 'promo_created', 'WELCOME10', 60 * DAY);

  const promo = (code: string, description: string, pct: number | null, amt: number | null, min: number, active: number, expires: string | null) =>
    q(`INSERT INTO promos (code, description, percent_off, amount_off_cents, min_cents, active, expires_on, uses, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT(code) DO UPDATE SET description = excluded.description, percent_off = excluded.percent_off, amount_off_cents = excluded.amount_off_cents,
         min_cents = excluded.min_cents, active = excluded.active, expires_on = excluded.expires_on, uses = 0`, code, description, pct, amt, min, active, expires, t - 60 * DAY);
  promo('WELCOME10', '10% off the rooms on your first booking', 10, null, 10_000, 1, null);
  promo('WEEKEND25', '$25 off weekend stays of $200 or more', null, 2_500, 20_000, 1, addDays(today, 60));
  promo('SUMMER15', '15% off summer trips', 15, null, 0, 0, addDays(today, -30));

  s.push(db.prepare('DELETE FROM room_nights'));
  s.push(db.prepare(`INSERT INTO room_nights (room_type_id, night, booked, capacity)
    WITH RECURSIVE n(rt, night, checkout, rooms) AS (
      SELECT room_type_id, checkin, checkout, rooms FROM bookings WHERE status IN ('confirmed', 'checked_in') AND checkout > ?1
      UNION ALL SELECT rt, date(night, '+1 day'), checkout, rooms FROM n WHERE date(night, '+1 day') < checkout)
    SELECT n.rt, n.night, SUM(n.rooms), MAX(rt.count, SUM(n.rooms)) FROM n JOIN room_types rt ON rt.id = n.rt WHERE n.night >= ?1 GROUP BY n.rt, n.night`).bind(addDays(today, -1)));

  for (let i = 0; i < s.length; i += 80) await db.batch(s.slice(i, i + 80));
}
