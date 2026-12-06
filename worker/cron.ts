import { addDays, todayISO } from '../shared/schema';
import type { Env } from './env';
import { day, html, tripLink } from './lib/booking';
import { notify } from './lib/notify';
import { ensureDemo, seedDemo } from './seed';

const H = 3600_000;
type Row = { id: string; ref: string; user_id: string; hotel_name: string; hotel_city: string; room_name: string; checkin: string; checkout: string; nights: number; rooms: number; guests: number; total_cents: number; checkin_time: string };
const COLS = 'b.id, b.ref, b.user_id, h.name AS hotel_name, h.city AS hotel_city, b.room_name, b.checkin, b.checkout, b.nights, b.rooms, b.guests, b.total_cents, h.checkin_time';

export async function runCron(env: Env, at: number) {
  const now = new Date(at);
  await maintain(env, now.getUTCHours() === 10 && now.getUTCMinutes() < 30);
}

// The account has no free cron slot, so live API traffic runs this at most every 30 minutes, and the demo reset once a day after 10:00 UTC.
export async function tick(env: Env) {
  const t = Date.now();
  const claim = await env.DB.prepare("INSERT INTO meta (key, value) VALUES ('tick', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1 WHERE CAST(meta.value AS INTEGER) < ?2")
    .bind(String(t), t - H / 2).run();
  if (!claim.meta.changes) return;
  const reset = new Date(t).getUTCHours() >= 10
    && (await env.DB.prepare("INSERT INTO meta (key, value) VALUES ('reset', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1 WHERE meta.value < ?1").bind(todayISO()).run()).meta.changes > 0;
  await maintain(env, reset);
}

// Cleanup, finished stays, reminders, and optionally the demo reset.
async function maintain(env: Env, reset: boolean) {
  if (reset) await seedDemo(env);
  const t = Date.now(), today = todayISO();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM codes WHERE expires_at < ?').bind(t - H),
    env.DB.prepare('DELETE FROM password_resets WHERE expires_at < ?').bind(t - H),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ? OR ended_at < ?').bind(t - 7 * 24 * H, t - 7 * 24 * H),
    env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(t - 24 * H),
    env.DB.prepare('DELETE FROM room_nights WHERE night < ?').bind(addDays(today, -2)),
  ]);
  await ensureDemo(env);

  const { results: done } = await env.DB.prepare(`SELECT ${COLS} FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.status IN ('confirmed', 'checked_in') AND b.checkout <= ? LIMIT 100`).bind(today).all<Row>();
  for (const b of done) {
    await env.DB.prepare("UPDATE bookings SET status = 'completed', review_asked_at = ?, updated_at = ? WHERE id = ?").bind(t, t, b.id).run();
    await notify(env, b.user_id, { type: 'review', title: `How was ${b.hotel_name}?`, body: 'Thanks for staying. Tell other travelers how it went. It takes a minute.', link: tripLink(b), email: true });
  }

  const { results: soon } = await env.DB.prepare(`SELECT ${COLS} FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.status = 'confirmed' AND b.reminder_sent_at IS NULL AND b.checkin <= ? AND b.checkin >= ? LIMIT 100`)
    .bind(addDays(today, 2), today).all<Row>();
  for (const b of soon) {
    await env.DB.prepare('UPDATE bookings SET reminder_sent_at = ? WHERE id = ?').bind(t, b.id).run();
    await notify(env, b.user_id, {
      type: 'reminder', title: `Your trip to ${b.hotel_city} is coming up`, link: tripLink(b), email: true,
      body: `${b.hotel_name} is expecting you on ${day(b.checkin)}. Check in from ${b.checkin_time}.`,
      html: html(`${b.hotel_name} is expecting you. Check in starts at ${b.checkin_time}. Need anything? Message the hotel from your trip page.`, b),
    });
  }
}
