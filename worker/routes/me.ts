import { Hono } from 'hono';
import { addDays, passwordChangeSchema, profileSchema, todayISO } from '../../shared/schema';
import type { App } from '../env';
import { audit, rateLimit, requireUser } from '../lib/auth';
import { BOOKING_LIST_COLS } from '../lib/booking';
import { hashPassword, verifyPassword } from '../lib/crypto';
import { ApiError, body, notFound, now } from '../lib/http';
import { getMe } from './auth';
import { cards, HOTEL_CARD_COLS } from './stays';

export const me = new Hono<App>();

// Guest summary: the old dashboard numbers plus spending by month for the last 12 months.
me.get('/dashboard', async (c) => {
  const u = requireUser(c);
  const db = c.env.DB;
  const since = new Date(); since.setUTCDate(1); since.setUTCMonth(since.getUTCMonth() - 11); since.setUTCHours(0, 0, 0, 0);
  const [stats, spend, monthly, next, cities] = await Promise.all([
    db.prepare(`SELECT COUNT(DISTINCT CASE WHEN status = 'completed' THEN hotel_id END) AS hotels, COALESCE(SUM(CASE WHEN status = 'completed' THEN nights * rooms END), 0) AS room_nights,
      COUNT(CASE WHEN status IN ('confirmed', 'checked_in') THEN 1 END) AS upcoming, COUNT(*) AS bookings FROM bookings WHERE user_id = ?`).bind(u.id).first(),
    db.prepare("SELECT COALESCE(SUM(CASE WHEN kind = 'charge' THEN amount_cents ELSE -amount_cents END), 0) AS cents FROM payments WHERE user_id = ?").bind(u.id).first<{ cents: number }>(),
    db.prepare(`SELECT strftime('%Y-%m', created_at / 1000, 'unixepoch') AS month, SUM(CASE WHEN kind = 'charge' THEN amount_cents ELSE -amount_cents END) AS cents
      FROM payments WHERE user_id = ? AND created_at >= ? GROUP BY 1`).bind(u.id, since.getTime()).all<{ month: string; cents: number }>(),
    db.prepare(`SELECT ${BOOKING_LIST_COLS} FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.user_id = ? AND b.status IN ('confirmed', 'checked_in') AND b.checkout >= ? ORDER BY b.checkin LIMIT 1`).bind(u.id, todayISO()).first(),
    db.prepare("SELECT DISTINCT h.city FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.user_id = ? AND b.status = 'completed'").bind(u.id).all<{ city: string }>(),
  ]);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(since); d.setUTCMonth(since.getUTCMonth() + i);
    const key = d.toISOString().slice(0, 7);
    return { month: key, cents: Math.max(0, monthly.results.find((m) => m.month === key)?.cents ?? 0) };
  });
  return c.json({ ...stats, spent_cents: spend?.cents ?? 0, months, next, cities: cities.results.map((r) => r.city) });
});

me.put('/profile', async (c) => {
  const u = requireUser(c);
  const d = await body(c, profileSchema);
  await c.env.DB.prepare('UPDATE users SET first_name = ?, last_name = ?, phone = ?, city = ?, newsletter = ?, updated_at = ? WHERE id = ?')
    .bind(d.first_name, d.last_name, d.phone, d.city, d.newsletter ? 1 : 0, now(), u.id).run();
  await audit(c, u.id, 'profile_updated', u.id);
  return c.json(await getMe(c.env.DB, u.id));
});

me.post('/password', async (c) => {
  const u = requireUser(c);
  await rateLimit(c, 'password', 5, 3600_000, u.id);
  if (u.is_demo) throw new ApiError(403, 'DEMO', 'Demo accounts cannot change the password. Make your own account to try this.');
  const d = await body(c, passwordChangeSchema);
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(u.id).first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(d.current, row.password_hash))) throw new ApiError(422, 'VALIDATION', 'Your current password is not right.', { current: 'This is not your current password' });
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(await hashPassword(d.next), now(), u.id),
    c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND id != ? AND ended_at IS NULL').bind(now(), u.id, u.session_id),
  ]);
  await audit(c, u.id, 'password_changed', u.id);
  return c.body(null, 204);
});

me.get('/notifications', async (c) => {
  const u = requireUser(c);
  const { results } = await c.env.DB.prepare('SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60').bind(u.id).all();
  return c.json(results);
});
me.get('/notifications/unread', async (c) => {
  const u = requireUser(c);
  const r = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL').bind(u.id).first<{ count: number }>();
  return c.json({ count: r?.count ?? 0 });
});
me.post('/notifications/read', async (c) => {
  const u = requireUser(c);
  const { id } = await c.req.json<{ id?: string }>().catch(() => ({ id: undefined }));
  if (id) await c.env.DB.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?').bind(now(), id, u.id).run();
  else await c.env.DB.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(now(), u.id).run();
  return c.body(null, 204);
});

me.get('/saved', async (c) => {
  const u = requireUser(c);
  const { results } = await c.env.DB.prepare(`SELECT ${HOTEL_CARD_COLS} FROM favorites f JOIN hotels h ON h.id = f.hotel_id WHERE f.user_id = ? AND h.status = 'live' ORDER BY f.created_at DESC`)
    .bind(u.id).all<Parameters<typeof cards>[1][number]>();
  const s = { checkin: todayISO(1), checkout: addDays(todayISO(1), 1), rooms: 1, guests: 2 };
  return c.json((await cards(c.env.DB, results, s)).map((h) => ({ ...h, saved: true })));
});
me.put('/saved/:hotel', async (c) => {
  const u = requireUser(c);
  const h = await c.env.DB.prepare("SELECT 1 FROM hotels WHERE id = ? AND status = 'live'").bind(c.req.param('hotel')).first();
  if (!h) throw notFound('That stay');
  await c.env.DB.prepare('INSERT INTO favorites (user_id, hotel_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(u.id, c.req.param('hotel'), now()).run();
  return c.body(null, 204);
});
me.delete('/saved/:hotel', async (c) => {
  const u = requireUser(c);
  await c.env.DB.prepare('DELETE FROM favorites WHERE user_id = ? AND hotel_id = ?').bind(u.id, c.req.param('hotel')).run();
  return c.body(null, 204);
});
