import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { Me, Role } from '../../shared/schema';
import { api, setSignedOutHandler } from './api';

type Ctx = {
  user: Me | null | undefined;
  setUser: (u: Me | null) => void;
  unread: number;
  refreshUnread: () => void;
  toast: (msg: string) => void;
  demo: (role: Role) => Promise<Me>;
  logout: () => Promise<void>;
};
const C = createContext<Ctx>(null!);
export const useSession = () => useContext(C);

export const homeFor = (u: Me) => (u.role === 'admin' ? '/admin' : u.role === 'owner' ? '/host' : '/trips');

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null | undefined>(undefined);
  const [unread, setUnread] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const nav = useNavigate();

  useEffect(() => { api<Me | null>('/auth/me').then(setUser).catch(() => setUser(null)); }, []);

  const toast = useCallback((m: string) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 3600);
  }, []);

  useEffect(() => setSignedOutHandler(() => setUser((u) => {
    if (u) nav(`/login?reason=expired&next=${encodeURIComponent(location.pathname)}`, { replace: true });
    return null;
  })), [nav]);

  const refreshUnread = useCallback(() => {
    if (!user) return setUnread(0);
    api<{ count: number }>('/me/notifications/unread').then((r) => setUnread(r.count)).catch(() => {});
  }, [user]);

  useEffect(() => {
    refreshUnread();
    if (!user) return;
    const i = setInterval(() => document.visibilityState === 'visible' && refreshUnread(), 60_000);
    return () => clearInterval(i);
  }, [user, refreshUnread]);

  const demo = async (role: Role) => {
    const u = await api<Me>('/auth/demo', { role });
    setUser(u);
    return u;
  };
  const logout = async () => {
    await api('/auth/logout', {}).catch(() => {});
    setUser(null);
    nav('/', { replace: true });
    toast('You are signed out');
  };

  return (
    <C.Provider value={{ user, setUser, unread, refreshUnread, toast, demo, logout }}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </C.Provider>
  );
}

// Sends signed out visitors to sign in, then back. Optionally limits a page to some roles.
export function useRequire(roles?: Role[]) {
  const { user } = useSession();
  const nav = useNavigate();
  useEffect(() => {
    if (user === null) nav(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    else if (user && roles && !roles.includes(user.role)) nav(homeFor(user), { replace: true });
  }, [user, nav, roles]);
  return user && (!roles || roles.includes(user.role)) ? user : null;
}

// Loads JSON for a page and exposes a reload.
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setError(null);
    api<T>(path).then((d) => live && setData(d)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [path, tick]);
  return { data, error, reload: () => setTick((t) => t + 1), setData };
}
