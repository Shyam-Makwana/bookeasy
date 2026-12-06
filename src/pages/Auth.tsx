import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import type { Me, Role } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { Button, DemoCode, Field, FormError } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { homeFor, useSession } from '../lib/session';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
type Challenge = { challenge: string; sent_to: string; demo_code?: string; purpose: 'verify' | 'login' };

const REASON: Record<string, string> = { expired: 'Your session ended. Please sign in again.' };

export default function Auth({ mode }: { mode: Mode }) {
  const [p] = useSearchParams();
  const { token } = useParams();
  const nav = useNavigate();
  const { setUser, demo, toast } = useSession();
  const [f, setF] = useState<Record<string, string>>({ role: p.get('role') === 'owner' ? 'owner' : 'guest' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<Challenge | null>(null);
  const [byCode, setByCode] = useState(false);
  const [done, setDone] = useState(false);
  const next = p.get('next');
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const signedIn = (u: Me) => { setUser(u); toast(`Welcome, ${u.first_name}`); nav(next && next.startsWith('/') ? next : homeFor(u), { replace: true }); };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErrs({}); setMsg(null);
    try { await fn(); } catch (e) { const x = e as ApiError; setErrs(x.fields ?? {}); setMsg(x.message); } finally { setBusy(false); }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (code) return signedIn(await api<Me>('/auth/verify', { challenge: code.challenge, code: f.code ?? '', purpose: code.purpose }));
      if (mode === 'login' && byCode) { setCode({ ...(await api<Challenge>('/auth/code', { email: f.email ?? '' })), purpose: 'login' }); return; }
      if (mode === 'login') {
        const r = await api<Me & { verify?: Omit<Challenge, 'purpose'> }>('/auth/login', { email: f.email ?? '', password: f.password ?? '' });
        if (r.verify) { setCode({ ...r.verify, purpose: 'verify' }); return; }
        return signedIn(r);
      }
      if (mode === 'signup') { setCode({ ...(await api<Challenge>('/auth/signup', f)), purpose: 'verify' }); return; }
      if (mode === 'forgot') { await api('/auth/forgot', { email: f.email ?? '' }); setDone(true); return; }
      await api('/auth/reset', { token, password: f.password ?? '' }); setDone(true);
    });
  };
  const resend = () => run(async () => { const r = await api<Omit<Challenge, 'purpose'>>('/auth/resend', { challenge: code!.challenge }); setCode({ ...r, purpose: code!.purpose }); toast('We sent a new code'); });
  const tryDemo = (r: Role) => run(async () => signedIn(await demo(r)));

  const title = code ? 'Check your email' : { login: 'Sign in', signup: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' }[mode];
  return (
    <div className="wrap page auth">
      <div className="auth-card">
        <div><h1>{title}</h1>
          {!code && mode === 'login' && <p className="muted" style={{ marginTop: 6 }}>New here? <Link to={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></p>}
          {!code && mode === 'signup' && <p className="muted" style={{ marginTop: 6 }}>Already have one? <Link to="/login">Sign in</Link></p>}
        </div>
        {p.get('reason') && REASON[p.get('reason')!] && <div className="alert alert-blue"><Icon name="info" /><span>{REASON[p.get('reason')!]}</span></div>}
        <form className="panel pad stack" onSubmit={submit} noValidate>
          <FormError msg={msg} />
          {done ? (
            <>
              <div className="alert alert-ok" role="status"><Icon name="check" /><span>{mode === 'forgot' ? 'If that email has an account, a reset link is on its way. It works for 1 hour.' : 'Your password is changed and every device was signed out.'}</span></div>
              <Link to="/login" className="btn btn-primary">Go to sign in</Link>
            </>
          ) : code ? (
            <>
              <p>We sent a 6 digit code to <strong>{code.sent_to}</strong>. It works for 10 minutes.</p>
              {code.demo_code && <DemoCode code={code.demo_code} />}
              <Field id="code" label="Code" error={errs.code}><input id="code" className="input code-input num" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={f.code ?? ''} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '') })} /></Field>
              <Button busy={busy}>{code.purpose === 'verify' ? 'Confirm email' : 'Sign in'}</Button>
              <div className="row between small"><button type="button" className="link" onClick={resend}>Send a new code</button><button type="button" className="link" onClick={() => { setCode(null); setF({ ...f, code: '' }); }}>Use another email</button></div>
            </>
          ) : (
            <>
              {mode === 'signup' && (
                <fieldset className="choice" style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="sr-only">I want to</legend>
                  <label><input type="radio" name="role" checked={f.role === 'guest'} onChange={() => setF({ ...f, role: 'guest' })} /><strong><Icon name="suitcase" />Book stays</strong><span>Find rooms and manage trips</span></label>
                  <label><input type="radio" name="role" checked={f.role === 'owner'} onChange={() => setF({ ...f, role: 'owner' })} /><strong><Icon name="key" />List my hotel</strong><span>Take bookings from guests</span></label>
                </fieldset>
              )}
              {mode === 'signup' && (
                <div className="grid2">
                  <Field id="first_name" label="First name" error={errs.first_name}><input id="first_name" className="input" autoComplete="given-name" value={f.first_name ?? ''} onChange={set('first_name')} /></Field>
                  <Field id="last_name" label="Last name" error={errs.last_name}><input id="last_name" className="input" autoComplete="family-name" value={f.last_name ?? ''} onChange={set('last_name')} /></Field>
                </div>
              )}
              {mode !== 'reset' && <Field id="email" label="Email" error={errs.email}><input id="email" className="input" type="email" autoComplete="email" value={f.email ?? ''} onChange={set('email')} /></Field>}
              {(mode === 'signup' || mode === 'reset' || (mode === 'login' && !byCode)) && (
                <Field id="password" label={mode === 'reset' ? 'New password' : 'Password'} error={errs.password} hint={mode !== 'login' ? 'At least 10 characters' : <Link to="/forgot">Forgot your password?</Link>}>
                  <input id="password" className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password ?? ''} onChange={set('password')} />
                </Field>
              )}
              <Button busy={busy}>{{ login: byCode ? 'Email me a code' : 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Save new password' }[mode]}</Button>
              {mode === 'login' && <button type="button" className="link" onClick={() => { setByCode(!byCode); setErrs({}); setMsg(null); }}>{byCode ? 'Sign in with a password instead' : 'Sign in with an email code instead'}</button>}
            </>
          )}
        </form>
        {(mode === 'login' || mode === 'signup') && !code && (
          <div className="stack">
            <div className="or">or look around with a demo account</div>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => tryDemo('guest')} disabled={busy}>Traveler</button>
              <button className="btn btn-ghost btn-sm" onClick={() => tryDemo('owner')} disabled={busy}>Hotel owner</button>
              <button className="btn btn-ghost btn-sm" onClick={() => tryDemo('admin')} disabled={busy}>Admin</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
