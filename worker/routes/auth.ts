import { Hono } from 'hono';
import { z } from 'zod';
import { codeSchema, email, forgotSchema, LIMITS, loginSchema, resetSchema, signupSchema } from '../../shared/schema';
import type { App, Ctx } from '../env';
import { audit, checkCode, endSession, issueCode, rateLimit, requireUser, startSession, USER_COLS } from '../lib/auth';
import { hashPassword, newId, randomToken, sha256, verifyPassword } from '../lib/crypto';
import { ApiError, body, now } from '../lib/http';
import { esc, layout, sendMail } from '../lib/mail';
import { notify } from '../lib/notify';
import { DEMO_EMAILS, seedDemo } from '../seed';

export const auth = new Hono<App>();
const DUMMY = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const BAD_LOGIN = 'That email and password do not match.';

export const getMe = (db: D1Database, id: string) => db.prepare(`SELECT ${USER_COLS} FROM users u WHERE u.id = ?`).bind(id).first();

auth.get('/me', (c) => c.json(c.get('user')));

auth.post('/signup', async (c) => {
  await rateLimit(c, 'signup', 5, 3600_000);
  const d = await body(c, signupSchema);
  if (await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(d.email).first()) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', { email: 'This email already has an account. Try signing in.' });
  }
  const id = newId(), t = now();
  await c.env.DB.prepare('INSERT INTO users (id, email, password_hash, role, first_name, last_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, d.email, await hashPassword(d.password), d.role, d.first_name, d.last_name, t, t).run();
  await audit(c, id, 'signup', id, { role: d.role });
  return c.json(await issueCode(c, { id, email: d.email, is_demo: 0 }, 'verify'), 201);
});

// Confirms the email from signup, or finishes a passwordless sign in.
auth.post('/verify', async (c) => {
  await rateLimit(c, 'verify', 30, 15 * 60_000);
  const d = await body(c, codeSchema.extend({ purpose: z.enum(['verify', 'login']) }));
  const userId = await checkCode(c, d.purpose, d.challenge, d.code);
  const u = await c.env.DB.prepare('SELECT status, role, first_name FROM users WHERE id = ?').bind(userId).first<{ status: string; role: string; first_name: string }>();
  if (!u || u.status === 'suspended') throw new ApiError(403, 'SUSPENDED', 'This account is suspended. Write to hello@shyammakwana.com for help.');
  if (d.purpose === 'verify') {
    await c.env.DB.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').bind(userId).run();
    c.executionCtx.waitUntil(notify(c.env, userId, {
      type: 'welcome', title: `Welcome to BookEasy, ${u.first_name}`, email: true,
      body: u.role === 'owner' ? 'Your account is ready. Add your first hotel and we will review it within a day.' : 'Your account is ready. Find a room, book it, and manage the trip right here.',
      link: u.role === 'owner' ? '/host/listings/new' : '/',
    }));
  }
  await startSession(c, userId);
  await audit(c, userId, 'login', userId, { via: d.purpose === 'login' ? 'code' : 'signup' });
  return c.json(await getMe(c.env.DB, userId));
});

auth.post('/resend', async (c) => {
  const { challenge } = await body(c, z.object({ challenge: z.string().min(10) }));
  const row = await c.env.DB.prepare('SELECT c.purpose, c.user_id, u.email, u.is_demo FROM codes c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.created_at > ?')
    .bind(challenge, now() - 30 * 60_000).first<{ purpose: 'login' | 'verify'; user_id: string; email: string; is_demo: number }>();
  if (!row) throw new ApiError(410, 'CODE_EXPIRED', 'Please start again.');
  return c.json(await issueCode(c, { id: row.user_id, email: row.email, is_demo: row.is_demo }, row.purpose));
});

auth.post('/login', async (c) => {
  await rateLimit(c, 'login', 20, 15 * 60_000);
  const d = await body(c, loginSchema);
  const u = await c.env.DB.prepare('SELECT id, email, password_hash, failed_logins, locked_until, status, email_verified, is_demo FROM users WHERE email = ?').bind(d.email)
    .first<{ id: string; email: string; password_hash: string; failed_logins: number; locked_until: number | null; status: string; email_verified: number; is_demo: number }>();
  if (u?.locked_until && u.locked_until > now()) {
    const mins = Math.ceil((u.locked_until - now()) / 60_000);
    throw new ApiError(423, 'LOCKED', `Too many wrong passwords. Try again in ${mins} ${mins === 1 ? 'minute' : 'minutes'}, or reset your password.`);
  }
  const ok = await verifyPassword(d.password, u?.password_hash ?? DUMMY);
  if (!u || !ok) {
    if (u) await failedLogin(c, u);
    throw new ApiError(401, 'BAD_LOGIN', BAD_LOGIN, { password: BAD_LOGIN });
  }
  if (u.status === 'suspended') throw new ApiError(403, 'SUSPENDED', 'This account is suspended. Write to hello@shyammakwana.com for help.');
  await c.env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').bind(u.id).run();
  if (!u.email_verified && !u.is_demo) return c.json({ verify: await issueCode(c, u, 'verify') });
  await startSession(c, u.id);
  await audit(c, u.id, 'login', u.id, { via: 'password' });
  return c.json(await getMe(c.env.DB, u.id));
});

async function failedLogin(c: Ctx, u: { id: string; failed_logins: number }) {
  const n = u.failed_logins + 1;
  const lock = n >= LIMITS.maxFailedLogins;
  await c.env.DB.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').bind(lock ? 0 : n, lock ? now() + LIMITS.lockMs : null, u.id).run();
  await audit(c, u.id, lock ? 'login_locked' : 'login_failed', u.id);
  if (lock) c.executionCtx.waitUntil(notify(c.env, u.id, { type: 'security', title: 'We paused sign in to your account', body: 'Someone typed the wrong password 5 times. Sign in is paused for 15 minutes. If this was not you, reset your password.', email: true }));
}

// Passwordless sign in. Always answers the same way so it does not reveal who has an account.
auth.post('/code', async (c) => {
  await rateLimit(c, 'login-code', 10, 15 * 60_000);
  const d = await body(c, z.object({ email }));
  const u = await c.env.DB.prepare("SELECT id, email, is_demo FROM users WHERE email = ? AND status = 'active'").bind(d.email).first<{ id: string; email: string; is_demo: number }>();
  if (!u) return c.json({ challenge: newId(), sent_to: d.email.replace(/^(.)(.*)(.@.*)$/, (_, a, b, z2) => a + '*'.repeat(Math.min(b.length, 6)) + z2) });
  return c.json(await issueCode(c, u, 'login'));
});

auth.post('/demo', async (c) => {
  await rateLimit(c, 'demo', 60, 3600_000);
  const { role } = await body(c, z.object({ role: z.enum(['guest', 'owner', 'admin']) }));
  const find = () => c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(DEMO_EMAILS[role]).first<{ id: string }>();
  let row = await find();
  if (!row) { await seedDemo(c.env); row = await find(); }
  if (!row) throw new ApiError(503, 'UNAVAILABLE', 'The demo is being reset. Please try again in a minute.');
  await startSession(c, row.id);
  await audit(c, row.id, 'login', row.id, { demo: true });
  return c.json(await getMe(c.env.DB, row.id));
});

auth.post('/logout', async (c) => {
  const u = c.get('user');
  await endSession(c);
  if (u) await audit(c, u.id, 'logout', u.id);
  return c.body(null, 204);
});

auth.post('/logout-all', async (c) => {
  const u = requireUser(c);
  await c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL').bind(now(), u.id).run();
  await endSession(c);
  return c.body(null, 204);
});

auth.post('/forgot', async (c) => {
  await rateLimit(c, 'forgot', 5, 3600_000);
  const d = await body(c, forgotSchema);
  const u = await c.env.DB.prepare('SELECT id, is_demo FROM users WHERE email = ?').bind(d.email).first<{ id: string; is_demo: number }>();
  if (u && !u.is_demo) {
    const token = randomToken();
    await c.env.DB.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), u.id, now() + 3600_000).run();
    const url = `${c.env.APP_URL}/reset/${token}`;
    c.executionCtx.waitUntil(sendMail(c.env, { to: d.email, subject: 'Reset your BookEasy password', html: layout('Reset your password', `<p>Use the button below to choose a new password. The link works for 1 hour.</p><p style="font-size:13px;color:#5C6385">${esc(url)}</p>`, { label: 'Choose a new password', url }) }));
    await audit(c, u.id, 'password_reset_requested', u.id);
  }
  return c.body(null, 204);
});

auth.post('/reset', async (c) => {
  await rateLimit(c, 'reset', 10, 3600_000);
  const d = await body(c, resetSchema);
  const h = await sha256(d.token);
  const r = await c.env.DB.prepare('SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?').bind(h, now()).first<{ user_id: string }>();
  if (!r) throw new ApiError(410, 'EXPIRED', 'This reset link has expired. Ask for a new one.');
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ?').bind(t, h),
    c.env.DB.prepare('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL, email_verified = 1, updated_at = ? WHERE id = ?').bind(await hashPassword(d.password), t, r.user_id),
    c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL').bind(t, r.user_id),
  ]);
  await audit(c, r.user_id, 'password_reset', r.user_id);
  c.executionCtx.waitUntil(notify(c.env, r.user_id, { type: 'security', title: 'Your password was changed', body: 'Your BookEasy password was just reset and every device was signed out. If this was not you, write to us right away.', email: true }));
  return c.body(null, 204);
});
