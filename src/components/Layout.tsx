import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import type { Me } from '../../shared/schema';
import { homeFor, useSession } from '../lib/session';
import { Icon, Logo, type IconName } from './Icon';
import { PageSkel } from './ui';

export function useTheme() {
  const [theme, setTheme] = useState<string | undefined>(() => document.documentElement.dataset.theme);
  const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const toggle = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('be-theme', next); } catch { /* private mode */ }
    setTheme(next);
  };
  return { dark, toggle };
}

type Item = { to: string; label: string; icon: IconName; end?: boolean };
export const ROLE_LABEL = { guest: 'Traveler', owner: 'Hotel owner', admin: 'Admin' } as const;

export function navFor(u: Me): { main: Item[]; tabs: Item[] } {
  const account: Item = { to: '/account', label: 'Account', icon: 'user' };
  if (u.role === 'admin') {
    const main: Item[] = [
      { to: '/admin', label: 'Overview', icon: 'chart', end: true }, { to: '/admin/listings', label: 'Listings', icon: 'building' },
      { to: '/admin/bookings', label: 'Bookings', icon: 'suitcase' }, { to: '/admin/users', label: 'Users', icon: 'users' },
      { to: '/admin/reviews', label: 'Reviews', icon: 'star' }, { to: '/admin/promos', label: 'Promo codes', icon: 'tag' }, { to: '/admin/audit', label: 'Activity log', icon: 'shield' },
    ];
    return { main, tabs: [...main.slice(0, 4), account] };
  }
  if (u.role === 'owner') {
    const main: Item[] = [
      { to: '/host', label: 'Overview', icon: 'chart', end: true }, { to: '/host/listings', label: 'Listings', icon: 'building' },
      { to: '/host/bookings', label: 'Bookings', icon: 'calendar' }, { to: '/host/reviews', label: 'Reviews', icon: 'star' },
    ];
    return { main, tabs: [...main, account] };
  }
  const main: Item[] = [
    { to: '/search', label: 'Stays', icon: 'search' }, { to: '/trips', label: 'Trips', icon: 'suitcase' }, { to: '/saved', label: 'Saved', icon: 'heart' },
  ];
  return { main, tabs: [{ to: '/', label: 'Home', icon: 'home', end: true }, ...main, account] };
}

function AccountMenu({ user }: { user: Me }) {
  const { logout } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const c = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', c); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', c); document.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button className="who" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}>
        <span className="avatar" aria-hidden="true">{user.first_name[0]}{user.last_name[0]}</span>
        <span className="who-t"><strong>{user.first_name}</strong><span>{ROLE_LABEL[user.role]}</span></span>
        <Icon name="down" />
      </button>
      {open && (
        <div className="menu-pop" role="menu">
          <Link role="menuitem" to="/account"><Icon name="user" />Account and profile</Link>
          <Link role="menuitem" to="/notifications"><Icon name="bell" />Notifications</Link>
          {user.role === 'guest' && <Link role="menuitem" to="/trips"><Icon name="suitcase" />My trips</Link>}
          {user.role !== 'guest' && <Link role="menuitem" to="/search"><Icon name="search" />Find a stay</Link>}
          <button role="menuitem" onClick={() => logout()}><Icon name="logout" />Sign out</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, unread } = useSession();
  const { dark, toggle } = useTheme();
  const { pathname } = useLocation();
  useEffect(() => { if (!location.hash) window.scrollTo(0, 0); }, [pathname]);
  const nav = user ? navFor(user) : null;
  const staffArea = user && user.role !== 'guest' && (pathname.startsWith('/host') || pathname.startsWith('/admin'));

  return (
    <div className={`shell${nav ? ' signed-in' : ''}`}>
      <a href="#main" className="skip">Skip to content</a>
      <header className="top">
        <div className="wrap top-in">
          <Link to={user && user.role !== 'guest' ? homeFor(user) : '/'} className="brand" aria-label="BookEasy home"><Logo /><span>BookEasy</span></Link>
          <nav className="top-nav" aria-label="Main">
            {nav ? (user!.role === 'guest' ? nav.main : [{ to: homeFor(user!), label: user!.role === 'admin' ? 'Admin' : 'Hosting', icon: 'chart' as const }, { to: '/search', label: 'Stays', icon: 'search' as const }]).map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === '/host' || i.to === '/admin' ? false : i.end}>{i.label}</NavLink>
            )) : (
              <><NavLink to="/search">Stays</NavLink><Link to="/#deals">Deals</Link><NavLink to="/about">How it works</NavLink></>
            )}
          </nav>
          <div className="top-actions">
            <button className="icon-btn" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}><Icon name={dark ? 'sun' : 'moon'} /></button>
            {user && <Link to="/notifications" className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><Icon name="bell" />{unread > 0 && <span className="dot num">{unread > 9 ? '9+' : unread}</span>}</Link>}
            {user ? <AccountMenu user={user} /> : user === null && (
              <><Link to="/login" className="btn btn-ghost btn-sm">Sign in</Link><Link to="/signup" className="btn btn-primary btn-sm hide-xs">Create account</Link></>
            )}
          </div>
        </div>
        {staffArea && nav && (
          <nav className="subnav" aria-label={user!.role === 'admin' ? 'Admin' : 'Hosting'}>
            <div className="wrap subnav-in">{nav.main.map((i) => <NavLink key={i.to} to={i.to} end={i.end}><Icon name={i.icon} />{i.label}</NavLink>)}</div>
          </nav>
        )}
      </header>
      {user?.is_demo === 1 && (
        <div className="demo-bar"><div className="wrap">
          <span>You are trying BookEasy as {user.first_name}, {ROLE_LABEL[user.role].toLowerCase()}. Demo data resets every night.</span>
          <Link to="/#try">Switch role</Link>
        </div></div>
      )}
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<PageSkel />}><Outlet /></Suspense>
      </main>
      <footer className="foot">
        <div className="wrap foot-in">
          <div className="foot-brand">
            <Link to="/" className="brand"><Logo /><span>BookEasy</span></Link>
            <p>A demo hotel booking site. No card is charged and no room is really booked. Started as my master's project.</p>
          </div>
          <nav aria-label="Explore" className="foot-col"><h2>Explore</h2><Link to="/search">All stays</Link><Link to="/search?city=Chicago">Chicago</Link><Link to="/search?city=New%20York">New York</Link><Link to="/search?city=Bloomington">Bloomington</Link></nav>
          <nav aria-label="BookEasy" className="foot-col"><h2>BookEasy</h2><Link to="/about">How it works</Link><Link to="/signup?role=owner">List your hotel</Link><Link to="/about#policies">Cancellation rules</Link></nav>
          <nav aria-label="Contact" className="foot-col"><h2>Contact</h2><a href="mailto:hello@shyammakwana.com">Email</a><a href="https://github.com/Shyam-Makwana/bookeasy" target="_blank" rel="noreferrer">GitHub</a><a href="https://shyammakwana.com" target="_blank" rel="noreferrer">shyammakwana.com</a></nav>
        </div>
      </footer>
      {nav && (
        <nav className="tabbar" aria-label="Main">
          {nav.tabs.map((i) => <NavLink key={i.to} to={i.to} end={i.end}><Icon name={i.icon} />{i.label}</NavLink>)}
        </nav>
      )}
    </div>
  );
}
