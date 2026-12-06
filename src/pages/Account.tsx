import { useState } from 'react';
import { Link } from 'react-router';
import type { Booking, Me } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { Bars, Button, Field, FormError, PageHead, PageSkel, Stat } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { money, money0, monthShort, plural } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';
import { TagCard } from './Trips';

type Dash = { hotels: number; room_nights: number; upcoming: number; bookings: number; spent_cents: number; months: { month: string; cents: number }[]; next: Booking | null; cities: string[] };

export function Account() {
  const user = useRequire();
  const { data } = useData<Dash>(user && user.role === 'guest' ? '/me/dashboard' : null);
  if (!user) return <PageSkel />;
  const ROLE = { guest: 'Traveler', owner: 'Hotel owner', admin: 'Admin' }[user.role];
  return (
    <div className="wrap page">
      <PageHead title={`Hi, ${user.first_name}`} sub={`${ROLE} account for ${user.email}`} />
      {user.role === 'guest' && data && (
        <section className="stack" aria-label="Your travel">
          <div className="stats">
            <Stat icon="suitcase" label="Upcoming trips" value={data.upcoming} />
            <Stat icon="bed" label="Nights stayed" value={data.room_nights} sub={data.cities.length ? `In ${data.cities.slice(0, 3).join(', ')}` : undefined} />
            <Stat icon="building" label="Hotels visited" value={data.hotels} />
            <Stat icon="receipt" label="Spent on stays" value={money0(data.spent_cents)} sub={`Across ${plural(data.bookings, 'booking')}`} />
          </div>
          <div className="split wide-l">
            <div className="panel pad stack"><h2 className="h3">Spending by month</h2>
              <Bars label="Spending in the last 12 months" format={money} data={data.months.map((m) => ({ key: m.month, label: monthShort(m.month), value: m.cents }))} /></div>
            <div className="stack-sm"><h2 className="h3">Next trip</h2>
              {data.next ? <TagCard b={data.next} href={`/trips/${data.next.id}`} /> : <div className="panel pad"><p className="muted">No trips planned. <Link to="/search">Find a stay</Link></p></div>}</div>
          </div>
        </section>
      )}
      {user.role !== 'guest' && (
        <div className="panel pad row between" style={{ marginBottom: 8 }}>
          <span>{user.role === 'owner' ? 'Your listings, bookings and reviews live in the hosting area.' : 'Listings, bookings, users, reviews, promo codes and the activity log live in the admin area.'}</span>
          <Link to={user.role === 'owner' ? '/host' : '/admin'} className="btn btn-primary">{user.role === 'owner' ? 'Go to hosting' : 'Go to admin'}</Link>
        </div>
      )}
      <div className="split" style={{ marginTop: 28 }}>
        <ProfileForm user={user} />
        <PasswordForm demo={!!user.is_demo} />
      </div>
    </div>
  );
}

function ProfileForm({ user }: { user: Me }) {
  const { setUser, toast } = useSession();
  const [f, setF] = useState({ first_name: user.first_name, last_name: user.last_name, phone: user.phone ?? '', city: user.city ?? '', newsletter: !!user.newsletter });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErrs({});
    try { setUser(await api<Me>('/me/profile', f, 'PUT')); toast('Profile saved'); }
    catch (x) { setErrs((x as ApiError).fields ?? {}); } finally { setBusy(false); }
  };
  return (
    <form className="panel pad stack" onSubmit={save} noValidate aria-labelledby="pf-t">
      <h2 id="pf-t" className="h3">Profile</h2>
      <div className="grid2">
        <Field id="first_name" label="First name" error={errs.first_name}><input id="first_name" className="input" autoComplete="given-name" value={f.first_name} onChange={set('first_name')} /></Field>
        <Field id="last_name" label="Last name" error={errs.last_name}><input id="last_name" className="input" autoComplete="family-name" value={f.last_name} onChange={set('last_name')} /></Field>
      </div>
      <div className="grid2">
        <Field id="phone" label="Mobile number" error={errs.phone} hint="Fills in your bookings"><input id="phone" className="input" type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field id="city" label="Home city" error={errs.city}><input id="city" className="input" autoComplete="address-level2" value={f.city} onChange={set('city')} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={f.newsletter} onChange={(e) => setF({ ...f, newsletter: e.target.checked })} /><span>Email me deals and new places to stay, about twice a month</span></label>
      <div className="actions"><Button busy={busy}>Save profile</Button></div>
    </form>
  );
}

function PasswordForm({ demo }: { demo: boolean }) {
  const { toast } = useSession();
  const [f, setF] = useState({ current: '', next: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg(null);
    try { await api('/me/password', f); setF({ current: '', next: '' }); toast('Password changed. Other devices were signed out.'); }
    catch (x) { const er = x as ApiError; setErrs(er.fields ?? {}); if (!er.fields || !Object.keys(er.fields).length) setMsg(er.message); } finally { setBusy(false); }
  };
  const outAll = async () => { await api('/auth/logout-all', {}); location.href = '/login'; };
  return (
    <div className="stack">
      <form className="panel pad stack" onSubmit={save} noValidate aria-labelledby="pw-t">
        <h2 id="pw-t" className="h3">Password</h2>
        {demo && <div className="alert alert-info"><Icon name="info" /><span>Demo accounts cannot change the password. Make your own account to try this.</span></div>}
        <FormError msg={msg} />
        <Field id="current" label="Current password" error={errs.current}><input id="current" className="input" type="password" autoComplete="current-password" value={f.current} disabled={demo} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
        <Field id="next" label="New password" error={errs.next} hint="At least 10 characters"><input id="next" className="input" type="password" autoComplete="new-password" value={f.next} disabled={demo} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
        <div className="actions"><Button busy={busy} disabled={demo}>Change password</Button></div>
      </form>
      <div className="panel pad row between">
        <span><strong className="block">Sign out everywhere</strong><span className="muted small">Ends every session on every device, this one too.</span></span>
        <button className="btn btn-ghost" onClick={outAll}><Icon name="logout" />Sign out everywhere</button>
      </div>
    </div>
  );
}
