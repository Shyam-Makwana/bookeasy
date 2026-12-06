import { Link, useNavigate } from 'react-router';
import type { StayCard as Card } from '../../shared/schema';
import { Icon, type IconName } from '../components/Icon';
import { StayCard } from '../components/SearchBar';
import { Empty, LoadError, PageHead, PageSkel } from '../components/ui';
import { api } from '../lib/api';
import { ago } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

export function Saved() {
  const user = useRequire();
  const { data, error, reload } = useData<Card[]>(user ? '/me/saved' : null);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  return (
    <div className="wrap page">
      <PageHead title="Saved stays" sub="Tap the heart on any stay to keep it here for later." />
      {data.length ? (
        <div className="cards">{data.map((h) => <StayCard key={h.id} h={h} />)}</div>
      ) : (
        <div className="panel"><Empty icon="heart" title="Nothing saved yet" text="Save stays while you compare, then come back to book."><Link to="/search" className="btn btn-primary">Browse stays</Link></Empty></div>
      )}
    </div>
  );
}

type Note = { id: string; type: string; title: string; body: string; link: string | null; read_at: number | null; created_at: number };
const ICON: Record<string, IconName> = { booking: 'suitcase', message: 'chat', review: 'star', listing: 'building', reminder: 'clock', account: 'shield' };

export function Notifications() {
  const user = useRequire();
  const nav = useNavigate();
  const { refreshUnread } = useSession();
  const { data, error, reload, setData } = useData<Note[]>(user ? '/me/notifications' : null);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  const unread = data.filter((n) => !n.read_at).length;
  const markAll = async () => { await api('/me/notifications/read', {}); setData(data.map((n) => ({ ...n, read_at: n.read_at ?? Date.now() }))); refreshUnread(); };
  const open = async (n: Note) => {
    if (!n.read_at) { api('/me/notifications/read', { id: n.id }).then(refreshUnread).catch(() => {}); setData(data.map((x) => (x.id === n.id ? { ...x, read_at: Date.now() } : x))); }
    if (n.link) nav(n.link);
  };
  return (
    <div className="wrap page narrow">
      <PageHead title="Notifications" sub={unread ? `${unread} unread` : 'You are all caught up.'}>
        {unread > 0 && <button className="btn btn-ghost" onClick={markAll}><Icon name="check" />Mark all as read</button>}
      </PageHead>
      {data.length ? (
        <div className="panel list-rows">
          {data.map((n) => (
            <button key={n.id} className={`note${n.read_at ? '' : ' unread'}`} onClick={() => open(n)}>
              <span className="note-ic"><Icon name={ICON[n.type] ?? 'bell'} /></span>
              <span className="note-b"><strong>{n.title}</strong><span>{n.body}</span><small>{ago(n.created_at)}</small></span>
              {!n.read_at && <span className="note-dot" aria-label="Unread" />}
            </button>
          ))}
        </div>
      ) : <div className="panel"><Empty icon="bell" title="No notifications yet" text="Booking updates, messages from hotels and reminders show up here." /></div>}
    </div>
  );
}
