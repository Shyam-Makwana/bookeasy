import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Badge, Button, Dialog, Empty, Field, LoadError, PageHead, PageSkel, Tabs } from '../components/ui';
import { Icon } from '../components/Icon';
import { api, ApiError } from '../lib/api';
import { ago, dateOf, dayYear, money, stamp } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

const ADMIN = ['admin'] as const;
type User = { id: string; email: string; role: string; first_name: string; last_name: string; status: string; is_demo: number; created_at: number; bookings: number; hotels: number; last_seen: number | null };

export function AdminUsers() {
  const me = useRequire([...ADMIN]);
  const { toast } = useSession();
  const [p, setP] = useSearchParams();
  const [q, setQ] = useState(p.get('q') ?? '');
  const role = p.get('role') ?? '';
  const { data, error, reload } = useData<User[]>(me ? `/admin/users?${new URLSearchParams({ q: p.get('q') ?? '', role })}` : null);
  const go = (next: Record<string, string>) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(next)) v ? n.set(k, v) : n.delete(k); setP(n, { replace: true }); };
  const act = async (u: User, action: 'suspend' | 'restore') => {
    try { await api(`/admin/users/${u.id}/${action}`, {}); toast(action === 'suspend' ? `${u.first_name} is suspended and signed out` : `${u.first_name} can sign in again`); reload(); }
    catch (x) { toast((x as Error).message); }
  };
  return (
    <div className="wrap page">
      <PageHead title="Users" sub="Find any account and suspend it if it misbehaves." />
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); go({ q }); }} role="search">
        <label htmlFor="uq" className="sr-only">Search users</label>
        <input id="uq" className="input" placeholder="Name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Tabs label="Role" value={role || 'all'} onChange={(r) => go({ role: r === 'all' ? '' : r })} items={[['all', 'Everyone'], ['guest', 'Travelers'], ['owner', 'Owners'], ['admin', 'Admins']]} />
      </form>
      {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.length ? (
        <div className="panel"><table className="tbl">
          <thead><tr><th>Name</th><th>Role</th><th>Activity</th><th>Joined</th><th>Status</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.map((u) => (
            <tr key={u.id}>
              <td className="main"><strong>{u.first_name} {u.last_name}</strong><span className="sub">{u.email}{u.is_demo ? ', demo' : ''}</span></td>
              <td data-l="Role"><Badge status={u.role} /></td>
              <td data-l="Activity">{u.role === 'admin' ? 'Staff' : u.role === 'owner' ? `${u.hotels} hotels` : `${u.bookings} bookings`}<span className="sub">{u.last_seen ? `Seen ${ago(u.last_seen)}` : 'Never signed in'}</span></td>
              <td data-l="Joined">{dateOf(u.created_at)}</td>
              <td data-l="Status"><Badge status={u.status} /></td>
              <td data-l="Actions" className="r">{u.role !== 'admin' && u.id !== me?.id && (u.status === 'active'
                ? <button className="btn btn-ghost btn-sm" onClick={() => act(u, 'suspend')}>Suspend</button>
                : <button className="btn btn-ghost btn-sm" onClick={() => act(u, 'restore')}>Restore</button>)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <div className="panel"><Empty icon="users" title="No users match" /></div>}
    </div>
  );
}

type Review = { id: string; rating: number; title: string; body: string; reply: string | null; hidden: number; created_at: number; hotel_name: string; hotel_id: string; author: string };

export function AdminReviews() {
  const me = useRequire([...ADMIN]);
  const { toast } = useSession();
  const { data, error, reload } = useData<Review[]>(me ? '/admin/reviews' : null);
  const [tab, setTab] = useState<'all' | 'low' | 'hidden'>('all');
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  const list = data.filter((r) => (tab === 'low' ? r.rating <= 2 : tab === 'hidden' ? r.hidden : true));
  const act = async (r: Review) => {
    try { await api(`/admin/reviews/${r.id}/${r.hidden ? 'show' : 'hide'}`, {}); toast(r.hidden ? 'Review is visible again' : 'Review hidden from guests'); reload(); }
    catch (x) { toast((x as Error).message); }
  };
  return (
    <div className="wrap page narrow">
      <PageHead title="Reviews" sub="Hide reviews that break the rules, like personal details or abuse. Low scores alone are not a reason." />
      <Tabs label="Reviews" value={tab} onChange={setTab} items={[['all', 'All', data.length], ['low', '1 or 2 stars', data.filter((r) => r.rating <= 2).length], ['hidden', 'Hidden', data.filter((r) => r.hidden).length]]} />
      <div className="stack" style={{ marginTop: 18 }}>
        {list.length ? list.map((r) => (
          <article key={r.id} className={`panel pad stack-sm${r.hidden ? ' dim' : ''}`}>
            <div className="rv-head"><span className="rating-n num">{r.rating}</span>
              <div><strong className="block">{r.title}</strong><span className="muted small">{r.author} about <Link to={`/stays/${r.hotel_id}`}>{r.hotel_name}</Link>, {stamp(r.created_at)}</span></div>
              {!!r.hidden && <Badge status="paused" label="Hidden" />}</div>
            <p>{r.body}</p>
            {r.reply && <div className="review-reply"><strong>Hotel reply</strong><p>{r.reply}</p></div>}
            <div><button className="btn btn-ghost btn-sm" onClick={() => act(r)}><Icon name={r.hidden ? 'eye' : 'x'} />{r.hidden ? 'Show again' : 'Hide review'}</button></div>
          </article>
        )) : <div className="panel"><Empty icon="star" title="No reviews here" /></div>}
      </div>
    </div>
  );
}

type Promo = { code: string; description: string; percent_off: number | null; amount_off_cents: number | null; min_cents: number; max_uses: number | null; uses: number; expires_on: string | null; active: number; created_at: number };

export function AdminPromos() {
  const me = useRequire([...ADMIN]);
  const { toast } = useSession();
  const { data, error, reload } = useData<Promo[]>(me ? '/admin/promos' : null);
  const [add, setAdd] = useState(false);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  const act = async (p: Promo) => {
    try { await api(`/admin/promos/${p.code}/${p.active ? 'end' : 'start'}`, {}); toast(p.active ? `${p.code} ended` : `${p.code} is on`); reload(); }
    catch (x) { toast((x as Error).message); }
  };
  return (
    <div className="wrap page">
      <PageHead title="Promo codes" sub="Codes take money off the room price before fees and taxes.">
        <button className="btn btn-primary" onClick={() => setAdd(true)}><Icon name="plus" />New code</button>
      </PageHead>
      {data.length ? (
        <div className="panel"><table className="tbl">
          <thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Ends</th><th>Status</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.map((p) => (
            <tr key={p.code}>
              <td className="main"><span className="code-pill">{p.code}</span><span className="sub">{p.description}</span></td>
              <td data-l="Discount">{p.percent_off ? `${p.percent_off}% off` : `${money(p.amount_off_cents ?? 0)} off`}<span className="sub">{p.min_cents ? `On rooms over ${money(p.min_cents)}` : 'No minimum'}</span></td>
              <td data-l="Used" className="num">{p.uses}{p.max_uses ? ` of ${p.max_uses}` : ''}</td>
              <td data-l="Ends">{p.expires_on ? dayYear(p.expires_on) : 'No end date'}</td>
              <td data-l="Status"><Badge status={p.active ? 'active' : 'paused'} label={p.active ? 'On' : 'Off'} /></td>
              <td data-l="Actions" className="r"><button className="btn btn-ghost btn-sm" onClick={() => act(p)}>{p.active ? 'End code' : 'Turn on'}</button></td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <div className="panel"><Empty icon="tag" title="No promo codes yet" /></div>}
      {add && <PromoDialog onClose={() => setAdd(false)} onDone={() => { setAdd(false); reload(); }} />}
    </div>
  );
}

function PromoDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [f, setF] = useState({ code: '', description: '', type: 'percent', value: '', min: '', max_uses: '', expires_on: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: k === 'code' ? e.target.value.toUpperCase() : e.target.value });
  const save = async () => {
    setBusy(true); setErrs({});
    try { await api('/admin/promos', { ...f, min: f.min || 0 }); toast(`${f.code} created`); onDone(); }
    catch (x) { const er = x as ApiError; setErrs(Object.keys(er.fields ?? {}).length ? er.fields : { code: er.message }); } finally { setBusy(false); }
  };
  return (
    <Dialog title="New promo code" onClose={onClose}>
      <div className="grid2">
        <Field id="p-code" label="Code" error={errs.code}><input id="p-code" className="input code-pill" value={f.code} onChange={set('code')} placeholder="SPRING20" /></Field>
        <Field id="p-type" label="Type" error={errs.type}><select id="p-type" className="input" value={f.type} onChange={set('type')}><option value="percent">Percent off</option><option value="amount">Dollars off</option></select></Field>
      </div>
      <Field id="p-desc" label="What guests see" error={errs.description}><input id="p-desc" className="input" value={f.description} onChange={set('description')} placeholder="20% off spring stays" /></Field>
      <div className="grid2">
        <Field id="p-val" label={f.type === 'percent' ? 'Percent off' : 'Dollars off'} error={errs.value}><input id="p-val" className="input" inputMode="decimal" value={f.value} onChange={set('value')} /></Field>
        <Field id="p-min" label="Minimum total" hint="Optional" error={errs.min}><input id="p-min" className="input" inputMode="decimal" value={f.min} onChange={set('min')} placeholder="0" /></Field>
      </div>
      <div className="grid2">
        <Field id="p-max" label="Max uses" hint="Optional" error={errs.max_uses}><input id="p-max" className="input" inputMode="numeric" value={f.max_uses} onChange={set('max_uses')} /></Field>
        <Field id="p-exp" label="Last day" hint="Optional" error={errs.expires_on}><input id="p-exp" className="input" type="date" value={f.expires_on} onChange={set('expires_on')} /></Field>
      </div>
      <div className="actions"><button className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy} onClick={save}>Create code</Button></div>
    </Dialog>
  );
}

type Entry = { id: string; action: string; target: string | null; detail: string | null; created_at: number; actor: string | null; actor_role: string | null };
const VIA: Record<string, string> = { password: 'With a password', code: 'With an email code', signup: 'Right after confirming email' };
function describe(raw: string | null) {
  let d: Record<string, unknown>;
  try { d = raw ? JSON.parse(raw) : {}; } catch { return ''; }
  if (d.demo) return 'Demo account';
  if (typeof d.via === 'string') return VIA[d.via] ?? '';
  if (d.role) return d.role === 'owner' ? 'As a hotel owner' : 'As a traveler';
  if (d.ref) return `${d.ref}, ${money(Number(d.total))}`;
  if (d.refund !== undefined) return `Refund ${money(Number(d.refund))}`;
  if (d.diff !== undefined) return `Difference ${money(Number(d.diff))}`;
  return [d.name, d.note, d.reason].filter((x) => typeof x === 'string').join(', ');
}
const words = (a: string) => a.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function AdminAudit() {
  const me = useRequire([...ADMIN]);
  const { data, error, reload } = useData<Entry[]>(me ? '/admin/audit' : null);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  return (
    <div className="wrap page">
      <PageHead title="Activity log" sub="Who changed what, newest first. The last 150 entries." />
      <div className="panel"><table className="tbl">
        <thead><tr><th>What</th><th>Who</th><th>When</th></tr></thead>
        <tbody>{data.map((a) => {
          const detail = describe(a.detail);
          return (
            <tr key={a.id}>
              <td className="main"><strong>{words(a.action)}</strong>{detail && <span className="sub">{detail}</span>}</td>
              <td data-l="Who">{a.actor ?? 'System'}{a.actor_role && <span className="sub">{a.actor_role === 'guest' ? 'Traveler' : a.actor_role === 'owner' ? 'Owner' : 'Admin'}</span>}</td>
              <td data-l="When">{stamp(a.created_at)}</td>
            </tr>
          );
        })}</tbody>
      </table></div>
    </div>
  );
}
