import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ratingWord } from '../../shared/schema';
import { STATUS_LABEL } from '../lib/format';
import { Icon, type IconName } from './Icon';

export const Spinner = () => <span className="spinner" aria-hidden="true" />;

export function Button({ busy, children, className = 'btn btn-primary', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return <button className={className} disabled={busy || p.disabled} aria-busy={busy || undefined} {...p}>{busy ? <Spinner /> : null}{children}</button>;
}

export function Field({ label, error, hint, id, children, className }: { label: string; error?: string; hint?: ReactNode; id: string; children: ReactNode; className?: string }) {
  return (
    <div className={`field${error ? ' invalid' : ''}${className ? ' ' + className : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <span className="hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="err" id={`${id}-err`} role="alert">{error}</span>}
    </div>
  );
}

export function FormError({ msg }: { msg: string | null }) {
  return msg ? <div className="alert alert-err" role="alert"><Icon name="info" /><span>{msg}</span></div> : null;
}

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.icon-btn)')?.focus();
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div className="dialog-head"><h2 id="dlg-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon = 'search', title, text, children }: { icon?: IconName; title: string; text?: string; children?: ReactNode }) {
  return <div className="empty"><span className="empty-ic"><Icon name={icon} /></span><p className="empty-t">{title}</p>{text && <p className="muted">{text}</p>}{children}</div>;
}

export function Skel({ h = 16, w = '100%', r }: { h?: number; w?: string | number; r?: number }) {
  return <div className="skel" style={{ height: h, width: w, borderRadius: r }} />;
}
export const PageSkel = () => <div className="wrap page" aria-busy="true" aria-label="Loading"><Skel h={34} w="40%" /><div style={{ height: 20 }} /><Skel h={160} r={12} /><div style={{ height: 12 }} /><Skel h={160} r={12} /></div>;
export const LoadError = ({ msg, retry }: { msg: string; retry?: () => void }) => (
  <div className="wrap page"><Empty icon="info" title="This page did not load" text={msg}>{retry && <button className="btn btn-ghost" onClick={retry}>Try again</button>}</Empty></div>
);

export function PageHead({ title, sub, back, children }: { title: ReactNode; sub?: ReactNode; back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {back && <Link to={back.to} className="back"><Icon name="back" />{back.label}</Link>}
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

const TONE: Record<string, string> = {
  confirmed: 'b-ok', checked_in: 'b-blue', completed: '', cancelled: 'b-red', live: 'b-ok', pending: 'b-amber', rejected: 'b-red', paused: '',
  active: 'b-ok', suspended: 'b-red', guest: '', owner: 'b-blue', admin: 'b-amber',
};
const LABEL: Record<string, string> = { ...STATUS_LABEL, live: 'Live', pending: 'Waiting for review', rejected: 'Needs changes', paused: 'Paused', active: 'Active', suspended: 'Suspended', guest: 'Traveler', owner: 'Owner', admin: 'Admin' };
export const Badge = ({ status, label }: { status: string; label?: string }) => <span className={`badge ${TONE[status] ?? ''}`}>{label ?? LABEL[status] ?? status}</span>;

export function Stars({ n, label = true }: { n: number; label?: boolean }) {
  return <span className="stars" aria-label={label ? `${n} star ${n === 1 ? 'property' : 'property'}` : undefined} role={label ? 'img' : undefined}>{Array.from({ length: n }, (_, i) => <Icon key={i} name="star" />)}</span>;
}

export function Rating({ rating, reviews, compact }: { rating: number | null; reviews: number; compact?: boolean }) {
  if (rating === null || !reviews) return <span className="rating-none">No reviews yet</span>;
  return (
    <span className="rating">
      <span className="rating-n num">{rating.toFixed(1)}</span>
      <span className="rating-t"><strong>{ratingWord(rating)}</strong>{!compact && <span className="muted"> {reviews} {reviews === 1 ? 'review' : 'reviews'}</span>}</span>
    </span>
  );
}

export function Stepper({ label, value, min, max, onChange, id }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; id: string }) {
  return (
    <div className="stepper">
      <span id={id}>{label}</span>
      <div className="stepper-c" role="group" aria-labelledby={id}>
        <button type="button" className="icon-btn sm" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Fewer ${label.toLowerCase()}`}><Icon name="minus" /></button>
        <output className="num" aria-live="polite">{value}</output>
        <button type="button" className="icon-btn sm" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}><Icon name="plus" /></button>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: [T, string, number?][]; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map(([v, l, n]) => (
        <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}{n !== undefined && <span className="tab-n num">{n}</span>}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: ReactNode; icon?: IconName }) {
  return (
    <div className="stat">
      {icon && <span className="stat-ic"><Icon name={icon} /></span>}
      <span className="stat-l">{label}</span>
      <span className="stat-v num">{value}</span>
      {sub && <span className="stat-s">{sub}</span>}
    </div>
  );
}

// Simple bar chart with a label under each bar and the value on hover and for screen readers.
export function Bars({ data, format, label }: { data: { key: string; label: string; value: number }[]; format: (n: number) => string; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <figure className="bars" aria-label={label}>
      <div className="bars-top" aria-hidden="true"><span>Highest {format(max)}</span><span>Total {format(total)}</span></div>
      <div className="bars-plot">
        {data.map((d) => (
          <div key={d.key} className="bar-col" title={`${d.label}: ${format(d.value)}`}>
            <span className="sr-only">{d.label}: {format(d.value)}</span>
            <div className="bar" style={{ height: `${Math.max(d.value ? 3 : 0, (d.value / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="bars-x" aria-hidden="true">{data.map((d) => <span key={d.key}>{d.label}</span>)}</div>
    </figure>
  );
}

export const DemoCode = ({ code }: { code: string }) => (
  <div className="alert alert-info"><Icon name="info" /><span>Demo and test accounts do not get email. Your code is <strong className="num">{code}</strong>.</span></div>
);
