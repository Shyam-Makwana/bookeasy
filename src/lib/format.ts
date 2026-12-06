import { freeUntil, POLICIES, todayISO, type Policy } from '../../shared/schema';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (cents: number) => usd.format(cents / 100);
export const money0 = (cents: number) => usd0.format(cents / 100);

const utc = (iso: string) => new Date(iso + 'T00:00:00Z');
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' });
const dShort = f({ month: 'short', day: 'numeric' });
const dWeek = f({ weekday: 'short', month: 'short', day: 'numeric' });
const dFull = f({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const dYear = f({ month: 'short', day: 'numeric', year: 'numeric' });
const mon = f({ month: 'short' });
const monYear = f({ month: 'long', year: 'numeric' });

export const day = (iso: string) => dWeek.format(utc(iso));
export const dayShort = (iso: string) => dShort.format(utc(iso));
export const dayFull = (iso: string) => dFull.format(utc(iso));
export const dayYear = (iso: string) => dYear.format(utc(iso));
export const monthShort = (ym: string) => mon.format(utc(ym + '-01'));
export const monthYear = (ms: number) => monYear.format(ms);
export const range = (a: string, b: string) => `${dayShort(a)} to ${dayShort(b)}`;
export const stamp = (ms: number) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(ms);
export const dateOf = (ms: number) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(ms);

export function ago(ms: number, now = Date.now()) {
  const m = Math.round((now - ms) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} ${d === 1 ? 'day' : 'days'} ago`;
  return dateOf(ms);
}

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const phone = (p: string | null) => (p && /^\d{10}$/.test(p) ? `(${p.slice(0, 3)}) ${p.slice(3, 6)}-${p.slice(6)}` : p ?? '');
export const time12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
export function cancelLine(policy: Policy, checkin: string) {
  const p = POLICIES[policy], until = freeUntil(policy, checkin), after = p.text.slice(p.text.indexOf('. ') + 2);
  return todayISO() < until ? `Free cancellation until ${dayShort(until)} (${plural(p.days, 'day')} before check in). ${after}` : `Free cancellation ended ${dayShort(until)}. ${after}`;
}
export const STATUS_LABEL: Record<string, string> = { confirmed: 'Confirmed', checked_in: 'Checked in', completed: 'Completed', cancelled: 'Cancelled' };
