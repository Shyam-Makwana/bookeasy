import { Hono } from 'hono';
import { addDays, promoSchema, rejectSchema, todayISO } from '../../shared/schema';
import type { App, Ctx } from '../env';
import { audit, requireUser } from '../lib/auth';
import { BOOKING_LIST_COLS } from '../lib/booking';
import { ApiError, body, conflict, notFound, now } from '../lib/http';
import { notify } from '../lib/notify';

export const admin = new Hono<App>();
const staff = (c: Ctx) => requireUser(c, ['admin']);

admin.get('/overview', async (c) => {
  staff(c);
  const db = c.env.DB, today = todayISO(), month = today.slice(0, 8) + '01';
  const [counts, money, daily, cities, pending] = await Promise.all([
    db.prepare(`SELECT (SELECT COUNT(*) FROM users WHERE role = 'guest') AS guests, (SELECT COUNT(*) FROM users WHERE role = 'owner') AS owners,
      (SELECT COUNT(*) FROM hotels WHERE status = 'live') AS live, (SELECT COUNT(*) FROM hotels WHERE status = 'pending') AS pending,
      (SELECT COUNT(*) FROM bookings WHERE status IN ('confirmed', 'checked_in')) AS active_bookings, (SELECT COUNT(*) FROM subscribers) AS subscribers,
      (SELECT COUNT(*) FROM reviews) AS reviews, (SELECT ROUND(AVG(rating), 2) FROM reviews WHERE hidden = 0) AS avg_rating`).first(),
    db.prepare(`SELECT COALESCE(SUM(CASE WHEN created_at >= ? THEN total_cents - refund_cents END), 0) AS gross_month,
      COALESCE(SUM(CASE WHEN created_at >= ? AND status != 'cancelled' THEN fee_cents END), 0) AS fees_month,
      COUNT(CASE WHEN created_at >= ? THEN 1 END) AS bookings_month, COUNT(CASE WHEN created_at >= ? AND status = 'cancelled' THEN 1 END) AS cancels_month
      FROM bookings`).bind(Date.parse(month), Date.parse(month), Date.parse(month), Date.parse(month)).first(),
    db.prepare(`SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS n, SUM(total_cents) AS cents FROM bookings WHERE created_at >= ? GROUP BY 1`)
      .bind(Date.parse(addDays(today, -29))).all<{ day: string; n: number; cents: number }>(),
    db.prepare(`SELECT h.city, COUNT(*) AS n, SUM(b.total_cents - b.refund_cents) AS cents FROM bookings b JOIN hotels h ON h.id = b.hotel_id GROUP BY h.city ORDER BY n DESC LIMIT 6`).all(),
    db.prepare(`SELECT h.id, h.name, h.city, h.state, h.created_at, u.first_name || ' ' || u.last_name AS owner FROM hotels h JOIN users u ON u.id = h.owner_id WHERE h.status = 'pending' ORDER BY h.created_at LIMIT 5`).all(),
  ]);
  const days = Array.from({ length: 30 }, (_, i) => { const d = addDays(today, i - 29); const r = daily.results.find((x) => x.day === d); return { day: d, n: r?.n ?? 0, cents: r?.cents ?? 0 }; });
  return c.json({ ...counts, ...money, days, cities: cities.results, pending: pending.results });
});

admin.get('/hotels', async (c) => {
  staff(c);
  const status = c.req.query('status') || 'pending';
  const { results } = await c.env.DB.prepare(`SELECT h.id, h.name, h.city, h.state, h.status, h.review_note, h.look, h.stars, h.kind, h.created_at, h.updated_at,
      u.first_name || ' ' || u.last_name AS owner, u.email AS owner_email,
      (SELECT id FROM photos p WHERE p.hotel_id = h.id ORDER BY position LIMIT 1) AS photo,
      (SELECT COUNT(*) FROM room_types WHERE hotel_id = h.id AND active = 1) AS room_types,
      (SELECT COUNT(*) FROM bookings WHERE hotel_id = h.id) AS bookings,
      (SELECT ROUND(AVG(rating), 1) FROM reviews r WHERE r.hotel_id = h.id AND r.hidden = 0) AS rating
    FROM hotels h JOIN users u ON u.id = h.owner_id WHERE ${status === 'all' ? '1 = 1' : 'h.status = ?'} ORDER BY h.updated_at DESC`).bind(...(status === 'all' ? [] : [status])).all();
  return c.json(results);
});

admin.post('/hotels/:id/:action{approve|reject|pause|restore}', async (c) => {
  const u = staff(c);
  const action = c.req.param('action');
  const h = await c.env.DB.prepare('SELECT id, name, owner_id, status, (SELECT COUNT(*) FROM room_types WHERE hotel_id = hotels.id AND active = 1) AS types FROM hotels WHERE id = ?')
    .bind(c.req.param('id')).first<{ id: string; name: string; owner_id: string; status: string; types: number }>();
  if (!h) throw notFound('That listing');
  const note = action === 'reject' || action === 'pause' ? (await body(c, rejectSchema)).note : null;
  const rule: Record<string, [string[], string]> = { approve: [['pending', 'rejected'], 'live'], reject: [['pending'], 'rejected'], pause: [['live'], 'paused'], restore: [['paused'], 'live'] };
  const [from, to] = rule[action];
  if (!from.includes(h.status)) throw conflict(`This listing is ${h.status}, so it cannot be changed that way.`);
  if (to === 'live' && !h.types) throw new ApiError(422, 'NO_ROOMS', 'This listing has no rooms yet. Ask the owner to add at least one room type.');
  await c.env.DB.prepare('UPDATE hotels SET status = ?, review_note = ?, updated_at = ? WHERE id = ?').bind(to, note, now(), h.id).run();
  await audit(c, u.id, `hotel_${action}`, h.id, note ? { note } : undefined);
  const msg: Record<string, [string, string]> = {
    approve: [`${h.name} is live`, 'Your listing passed review and guests can book it now.'],
    reject: [`${h.name} needs changes`, `Our review found something to fix: ${note}. Edit the listing and it goes back to review.`],
    pause: [`${h.name} was paused`, `We paused your listing: ${note}. Write to us to sort it out.`],
    restore: [`${h.name} is live again`, 'Your listing is back in search.'],
  };
  c.executionCtx.waitUntil(notify(c.env, h.owner_id, { type: 'listing', title: msg[action][0], body: msg[action][1], link: `/host/listings/${h.id}`, email: true }));
  return c.body(null, 204);
});

admin.get('/bookings', async (c) => {
  staff(c);
  const q = c.req.query();
  const args: unknown[] = [];
  let sql = `SELECT ${BOOKING_LIST_COLS}, u.email AS user_email FROM bookings b JOIN hotels h ON h.id = b.hotel_id JOIN users u ON u.id = b.user_id WHERE 1 = 1`;
  if (q.status) { sql += ' AND b.status = ?'; args.push(q.status); }
  if (q.q) { sql += ' AND (b.ref LIKE ? OR b.guest_name LIKE ? OR h.name LIKE ? OR u.email LIKE ?)'; args.push(`%${q.q.toUpperCase()}%`, `%${q.q}%`, `%${q.q}%`, `%${q.q}%`); }
  sql += ' ORDER BY b.created_at DESC LIMIT 100';
  const { results } = await c.env.DB.prepare(sql).bind(...args).all();
  return c.json(results);
});

admin.get('/users', async (c) => {
  staff(c);
  const q = c.req.query('q') ?? '', role = c.req.query('role') ?? '';
  const { results } = await c.env.DB.prepare(`SELECT u.id, u.email, u.role, u.first_name, u.last_name, u.status, u.is_demo, u.created_at,
      (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS bookings, (SELECT COUNT(*) FROM hotels h WHERE h.owner_id = u.id) AS hotels,
      (SELECT MAX(last_seen_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen
    FROM users u WHERE (u.email LIKE ?1 OR u.first_name || ' ' || u.last_name LIKE ?1) AND (?2 = '' OR u.role = ?2) ORDER BY u.created_at DESC LIMIT 100`).bind(`%${q}%`, role).all();
  return c.json(results);
});

admin.post('/users/:id/:action{suspend|restore}', async (c) => {
  const u = staff(c);
  const id = c.req.param('id');
  if (id === u.id) throw conflict('You cannot suspend yourself.');
  const target = await c.env.DB.prepare('SELECT role, is_demo FROM users WHERE id = ?').bind(id).first<{ role: string; is_demo: number }>();
  if (!target) throw notFound('That user');
  if (target.role === 'admin') throw conflict('Admins cannot be suspended here.');
  const suspend = c.req.param('action') === 'suspend';
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').bind(suspend ? 'suspended' : 'active', now(), id),
    ...(suspend ? [c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL').bind(now(), id)] : []),
  ]);
  await audit(c, u.id, suspend ? 'user_suspended' : 'user_restored', id);
  return c.body(null, 204);
});

admin.get('/reviews', async (c) => {
  staff(c);
  const { results } = await c.env.DB.prepare(`SELECT r.id, r.rating, r.title, r.body, r.reply, r.hidden, r.created_at, h.name AS hotel_name, h.id AS hotel_id, u.first_name || ' ' || u.last_name AS author
    FROM reviews r JOIN hotels h ON h.id = r.hotel_id JOIN users u ON u.id = r.user_id ORDER BY r.created_at DESC LIMIT 100`).all();
  return c.json(results);
});
admin.post('/reviews/:id/:action{hide|show}', async (c) => {
  const u = staff(c);
  await c.env.DB.prepare('UPDATE reviews SET hidden = ? WHERE id = ?').bind(c.req.param('action') === 'hide' ? 1 : 0, c.req.param('id')).run();
  await audit(c, u.id, `review_${c.req.param('action')}`, c.req.param('id'));
  return c.body(null, 204);
});

admin.get('/promos', async (c) => {
  staff(c);
  const { results } = await c.env.DB.prepare('SELECT * FROM promos ORDER BY active DESC, created_at DESC').all();
  return c.json(results);
});
admin.post('/promos', async (c) => {
  const u = staff(c);
  const d = await body(c, promoSchema);
  const r = await c.env.DB.prepare(`INSERT INTO promos (code, description, percent_off, amount_off_cents, min_cents, max_uses, expires_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO NOTHING`)
    .bind(d.code, d.description, d.type === 'percent' ? Math.round(d.value) : null, d.type === 'amount' ? Math.round(d.value * 100) : null, Math.round(d.min * 100), d.max_uses, d.expires_on, now()).run();
  if (!r.meta.changes) throw new ApiError(409, 'TAKEN', 'That code already exists.', { code: 'That code already exists' });
  await audit(c, u.id, 'promo_created', d.code);
  return c.body(null, 201);
});
admin.post('/promos/:code/:action{end|start}', async (c) => {
  const u = staff(c);
  await c.env.DB.prepare('UPDATE promos SET active = ? WHERE code = ?').bind(c.req.param('action') === 'start' ? 1 : 0, c.req.param('code')).run();
  await audit(c, u.id, `promo_${c.req.param('action')}`, c.req.param('code'));
  return c.body(null, 204);
});

admin.get('/audit', async (c) => {
  staff(c);
  const { results } = await c.env.DB.prepare(`SELECT a.id, a.action, a.target, a.detail, a.created_at, u.first_name || ' ' || u.last_name AS actor, u.role AS actor_role
    FROM audit a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 150`).all();
  return c.json(results);
});
