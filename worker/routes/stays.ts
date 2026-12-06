import { Hono } from 'hono';
import { addDays, freeUntil, promoDiscount, quote, staySchema, subscribeSchema, todayISO, type Amenity, type Policy, type StayCard } from '../../shared/schema';
import type { App } from '../env';
import { rateLimit } from '../lib/auth';
import { ApiError, body, notFound, now } from '../lib/http';
import { checkDates, roomsLeft } from '../lib/inventory';
import { layout, sendMail } from '../lib/mail';

export const stays = new Hono<App>();

type HotelRow = {
  id: string; name: string; kind: StayCard['kind']; stars: number; neighborhood: string; city: string; state: string; policy: Policy;
  amenities: string; look: number; weekend_pct: number; photo: string | null; rating: number | null; reviews: number;
};
type TypeRow = { id: string; hotel_id: string; price_cents: number; count: number; guests: number; breakfast: number };

export const HOTEL_CARD_COLS = `h.id, h.name, h.kind, h.stars, h.neighborhood, h.city, h.state, h.policy, h.amenities, h.look, h.weekend_pct,
  (SELECT id FROM photos p WHERE p.hotel_id = h.id ORDER BY position LIMIT 1) AS photo,
  (SELECT ROUND(AVG(rating), 1) FROM reviews r WHERE r.hotel_id = h.id AND r.hidden = 0) AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.hotel_id = h.id AND r.hidden = 0) AS reviews`;

// Reads dates from the query, falling back to tomorrow for one night.
function stayFrom(q: Record<string, string>) {
  const checkin = q.checkin || todayISO(1);
  const r = staySchema.safeParse({ checkin, checkout: q.checkout || addDays(checkin, 1), rooms: q.rooms || 1, guests: q.guests || 2 });
  if (!r.success) throw new ApiError(422, 'VALIDATION', 'Check the dates, rooms and guests.');
  checkDates(r.data.checkin, r.data.checkout);
  return r.data;
}

export async function cards(db: D1Database, hotels: HotelRow[], s: { checkin: string; checkout: string; rooms: number; guests: number }, savedIds = new Set<string>()) {
  if (!hotels.length) return [];
  const ph = hotels.map(() => '?').join(',');
  const { results: types } = await db.prepare(`SELECT id, hotel_id, price_cents, count, guests, breakfast FROM room_types WHERE active = 1 AND hotel_id IN (${ph})`)
    .bind(...hotels.map((h) => h.id)).all<TypeRow>();
  const left = await roomsLeft(db, types, s.checkin, s.checkout);
  return hotels.map((h): StayCard => {
    const fits = types.filter((t) => t.hotel_id === h.id && t.guests * s.rooms >= s.guests && (left.get(t.id) ?? 0) >= s.rooms);
    const cheapest = fits.sort((a, b) => a.price_cents - b.price_cents)[0];
    const q = cheapest ? quote(cheapest.price_cents, s.rooms, s.checkin, s.checkout, h.weekend_pct) : null;
    return {
      id: h.id, name: h.name, kind: h.kind, stars: h.stars, neighborhood: h.neighborhood, city: h.city, state: h.state, policy: h.policy,
      amenities: JSON.parse(h.amenities) as Amenity[], look: h.look, photo: h.photo, rating: h.rating, reviews: h.reviews,
      from_cents: q ? Math.round(q.room_cents / q.nights / s.rooms) : null, total_cents: q?.total_cents ?? null,
      rooms_left: cheapest ? fits.reduce((n, t) => n + (left.get(t.id) ?? 0), 0) : 0, breakfast: fits.some((t) => t.breakfast === 1),
      saved: savedIds.has(h.id),
    };
  });
}

async function savedSet(db: D1Database, userId?: string) {
  if (!userId) return new Set<string>();
  const { results } = await db.prepare('SELECT hotel_id FROM favorites WHERE user_id = ?').bind(userId).all<{ hotel_id: string }>();
  return new Set(results.map((r) => r.hotel_id));
}

stays.get('/cities', async (c) => {
  const { results } = await c.env.DB.prepare("SELECT city, state, COUNT(*) AS stays, MIN(look) AS look FROM hotels WHERE status = 'live' GROUP BY city, state ORDER BY stays DESC, city").all();
  return c.json(results);
});

stays.get('/stays', async (c) => {
  const q = c.req.query();
  const s = stayFrom(q);
  const city = (q.city ?? '').split(',')[0].trim();
  const { results } = await c.env.DB.prepare(`SELECT ${HOTEL_CARD_COLS} FROM hotels h WHERE h.status = 'live' ${city ? 'AND h.city = ? COLLATE NOCASE' : ''} ORDER BY h.created_at`)
    .bind(...(city ? [city] : [])).all<HotelRow>();
  const all = await cards(c.env.DB, results, s, await savedSet(c.env.DB, c.get('user')?.id));
  const available = all.filter((h) => h.from_cents !== null);
  const prices = available.map((h) => h.from_cents!);
  const list = (k: string) => (q[k] ? q[k].split(',').filter(Boolean) : []);
  const stars = list('stars').map(Number), kinds = list('kind'), amen = list('amenities');
  const minP = Number(q.min_price) * 100 || 0, maxP = Number(q.max_price) * 100 || Infinity, minR = Number(q.rating) || 0;
  let out = available.filter((h) =>
    h.from_cents! >= minP && h.from_cents! <= maxP && (!stars.length || stars.includes(h.stars)) && (!kinds.length || kinds.includes(h.kind)) &&
    (h.rating ?? 0) >= minR && amen.every((a) => h.amenities.includes(a as Amenity)) && (!q.breakfast || h.breakfast) &&
    (!q.free_cancel || todayISO() < freeUntil(h.policy, s.checkin)));
  const score = (h: StayCard) => (h.rating ?? 3.5) * Math.log10(10 + h.reviews) + h.stars * 0.15;
  const sorts: Record<string, (a: StayCard, b: StayCard) => number> = {
    price: (a, b) => a.from_cents! - b.from_cents!, price_desc: (a, b) => b.from_cents! - a.from_cents!,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews, stars: (a, b) => b.stars - a.stars || a.from_cents! - b.from_cents!,
    recommended: (a, b) => score(b) - score(a),
  };
  out = out.sort(sorts[q.sort] ?? sorts.recommended);
  return c.json({
    stay: s, city: city || null, results: out, total: available.length, sold_out: all.length - available.length,
    price_range: prices.length ? [Math.floor(Math.min(...prices) / 100), Math.ceil(Math.max(...prices) / 100)] : null,
  });
});

// Featured stays for the home page: best rated, and the lowest prices this weekend.
stays.get('/featured', async (c) => {
  const fri = (() => { let d = todayISO(1); while (new Date(d + 'T00:00:00Z').getUTCDay() !== 5) d = addDays(d, 1); return d; })();
  const s = { checkin: fri, checkout: addDays(fri, 2), rooms: 1, guests: 2 };
  const { results } = await c.env.DB.prepare(`SELECT ${HOTEL_CARD_COLS} FROM hotels h WHERE h.status = 'live'`).all<HotelRow>();
  const all = (await cards(c.env.DB, results, s, await savedSet(c.env.DB, c.get('user')?.id))).filter((h) => h.from_cents !== null);
  const top = [...all].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews).slice(0, 8);
  const deals = [...all].sort((a, b) => a.from_cents! - b.from_cents!).slice(0, 4);
  const promo = await c.env.DB.prepare("SELECT code, description FROM promos WHERE active = 1 AND (expires_on IS NULL OR expires_on >= ?) AND (max_uses IS NULL OR uses < max_uses) ORDER BY created_at LIMIT 1")
    .bind(todayISO()).first();
  return c.json({ weekend: s, top, deals, promo });
});

stays.get('/stays/:id', async (c) => {
  const id = c.req.param('id');
  const user = c.get('user');
  const h = await c.env.DB.prepare(`SELECT h.*, u.first_name AS owner_name, (SELECT ROUND(AVG(rating), 1) FROM reviews r WHERE r.hotel_id = h.id AND r.hidden = 0) AS rating,
      (SELECT COUNT(*) FROM reviews r WHERE r.hotel_id = h.id AND r.hidden = 0) AS reviews FROM hotels h JOIN users u ON u.id = h.owner_id WHERE h.id = ?`)
    .bind(id).first<Record<string, unknown> & { status: string; owner_id: string; weekend_pct: number; amenities: string; city: string; owner_name: string }>();
  if (!h || (h.status !== 'live' && user?.id !== h.owner_id && user?.role !== 'admin')) throw notFound('That stay');
  const s = stayFrom(c.req.query());
  const [types, photos, reviews, hist, similar, saved] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM room_types WHERE hotel_id = ? AND active = 1 ORDER BY position, price_cents').bind(id).all<TypeRow & Record<string, unknown>>(),
    c.env.DB.prepare('SELECT id FROM photos WHERE hotel_id = ? ORDER BY position').bind(id).all<{ id: string }>(),
    c.env.DB.prepare(`SELECT r.id, r.rating, r.title, r.body, r.reply, r.replied_at, r.created_at, u.first_name, u.city, b.nights, b.room_name
      FROM reviews r JOIN users u ON u.id = r.user_id JOIN bookings b ON b.id = r.booking_id WHERE r.hotel_id = ? AND r.hidden = 0 ORDER BY r.created_at DESC LIMIT 30`).bind(id).all(),
    c.env.DB.prepare('SELECT rating, COUNT(*) AS n FROM reviews WHERE hotel_id = ? AND hidden = 0 GROUP BY rating').bind(id).all<{ rating: number; n: number }>(),
    c.env.DB.prepare(`SELECT ${HOTEL_CARD_COLS} FROM hotels h WHERE h.status = 'live' AND h.city = ? AND h.id != ? LIMIT 3`).bind(h.city, id).all<HotelRow>(),
    user ? c.env.DB.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND hotel_id = ?').bind(user.id, id).first() : null,
  ]);
  const left = await roomsLeft(c.env.DB, types.results, s.checkin, s.checkout);
  const rooms = types.results.map((t) => {
    const n = left.get(t.id) ?? 0;
    const fits = t.guests * s.rooms >= s.guests && n >= s.rooms;
    return { ...t, rooms_left: n, fits, quote: fits ? quote(t.price_cents, s.rooms, s.checkin, s.checkout, h.weekend_pct) : null };
  });
  return c.json({
    hotel: { ...h, amenities: JSON.parse(h.amenities), saved: !!saved },
    stay: s, rooms, photos: photos.results.map((p) => p.id), reviews: reviews.results,
    histogram: [5, 4, 3, 2, 1].map((r) => ({ rating: r, n: hist.results.find((x) => x.rating === r)?.n ?? 0 })),
    similar: await cards(c.env.DB, similar.results, s),
  });
});

stays.get('/photos/:id', async (c) => {
  const p = await c.env.DB.prepare('SELECT mime, data FROM photos WHERE id = ?').bind(c.req.param('id')).first<{ mime: string; data: ArrayBuffer | number[] }>();
  if (!p) return c.body(null, 404);
  const bytes = p.data instanceof ArrayBuffer ? new Uint8Array(p.data) : new Uint8Array(p.data);
  return c.body(bytes, 200, { 'content-type': p.mime, 'cache-control': 'public, max-age=31536000, immutable' });
});

stays.get('/promo/:code', async (c) => {
  await rateLimit(c, 'promo', 40, 15 * 60_000);
  const p = await findPromo(c.env.DB, c.req.param('code'));
  const room = Number(c.req.query('room_cents')) || 0;
  if (room < p.min_cents) throw new ApiError(422, 'PROMO_MIN', `This code needs a room total of at least $${p.min_cents / 100}.`, { promo: `Needs a room total of at least $${p.min_cents / 100}` });
  return c.json({ code: p.code, description: p.description, discount_cents: promoDiscount(p, room) });
});

export type Promo = { code: string; description: string; percent_off: number | null; amount_off_cents: number | null; min_cents: number; max_uses: number | null; uses: number; expires_on: string | null; active: number };
export async function findPromo(db: D1Database, code: string) {
  const p = await db.prepare('SELECT * FROM promos WHERE code = ?').bind(code.trim().toUpperCase()).first<Promo>();
  const bad = (m: string) => new ApiError(422, 'PROMO_INVALID', m, { promo: m });
  if (!p || !p.active) throw bad('That code is not valid.');
  if (p.expires_on && p.expires_on < todayISO()) throw bad('That code has expired.');
  if (p.max_uses !== null && p.uses >= p.max_uses) throw bad('That code has been fully used.');
  return p;
}

stays.post('/subscribe', async (c) => {
  await rateLimit(c, 'subscribe', 5, 3600_000);
  const d = await body(c, subscribeSchema);
  const r = await c.env.DB.prepare('INSERT INTO subscribers (email, created_at) VALUES (?, ?) ON CONFLICT(email) DO NOTHING').bind(d.email, now()).run();
  if (r.meta.changes) {
    c.executionCtx.waitUntil(sendMail(c.env, { to: d.email, subject: 'You are on the BookEasy list', html: layout('Thanks for subscribing', '<p>We will send you a short note when there are new stays and weekend deals. One email a month at most.</p>', { label: 'Find a stay', url: c.env.APP_URL }) }));
  }
  return c.body(null, 204);
});
