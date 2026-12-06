import { useState } from 'react';
import { Link } from 'react-router';
import { todayISO, type Booking } from '../../shared/schema';
import { Cover } from '../components/Facade';
import { Icon } from '../components/Icon';
import { Badge, Empty, LoadError, PageHead, PageSkel, Tabs } from '../components/ui';
import { money, plural, range } from '../lib/format';
import { useData, useRequire } from '../lib/session';

type Tab = 'upcoming' | 'past' | 'cancelled';

export function bucket(b: Booking): Tab {
  if (b.status === 'cancelled') return 'cancelled';
  return b.status === 'completed' || b.checkout < todayISO() ? 'past' : 'upcoming';
}

export function TagCard({ b, href }: { b: Booking; href: string }) {
  const days = Math.round((Date.parse(b.checkin) - Date.parse(todayISO())) / 86400_000);
  return (
    <Link to={href} className={`tag-card${b.status === 'cancelled' ? ' muted-tag' : ''}`}>
      <Cover photo={b.hotel_photo} look={b.hotel_look} id={b.hotel_id} name={b.hotel_name} />
      <div className="tag-body">
        <div className="row"><Badge status={b.status} />{b.status === 'confirmed' && days >= 0 && days <= 7 && <span className="badge b-amber">{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</span>}{!!b.unread && <span className="badge b-blue">{plural(b.unread, 'new message')}</span>}</div>
        <strong style={{ fontSize: '1.05rem' }}>{b.hotel_name}</strong>
        <span className="tag-dates">{range(b.checkin, b.checkout)}</span>
        <span className="muted small">{b.hotel_city}, {plural(b.nights, 'night')}, {b.rooms} x {b.room_name.toLowerCase()}, {money(b.total_cents)}</span>
        <span className="tag-ref num">{b.ref}</span>
      </div>
    </Link>
  );
}

export function Trips() {
  const user = useRequire();
  const { data, error, reload } = useData<Booking[]>(user ? '/bookings' : null);
  const [tab, setTab] = useState<Tab>('upcoming');
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  const groups = { upcoming: [] as Booking[], past: [] as Booking[], cancelled: [] as Booking[] };
  for (const b of data) groups[bucket(b)].push(b);
  groups.upcoming.reverse();
  const list = groups[tab];
  const toReview = groups.past.filter((b) => b.status === 'completed' && !b.reviewed);
  return (
    <div className="wrap page">
      <PageHead title="Trips" sub="Every booking you made, with receipts, changes and messages to the hotel.">
        <Link to="/search" className="btn btn-primary"><Icon name="search" />Find a stay</Link>
      </PageHead>
      {toReview.length > 0 && tab !== 'past' && (
        <div className="alert alert-blue" style={{ marginBottom: 18 }}><Icon name="star" /><span>You have {plural(toReview.length, 'stay')} to review. <button className="link" onClick={() => setTab('past')}>See past trips</button></span></div>
      )}
      <Tabs label="Trips" value={tab} onChange={setTab} items={[['upcoming', 'Upcoming', groups.upcoming.length], ['past', 'Past', groups.past.length], ['cancelled', 'Cancelled', groups.cancelled.length]]} />
      <div style={{ marginTop: 20 }}>
        {list.length ? <div className="tags">{list.map((b) => <TagCard key={b.id} b={b} href={`/trips/${b.id}`} />)}</div> : (
          <div className="panel"><Empty icon="suitcase" title={tab === 'upcoming' ? 'No trips planned yet' : tab === 'past' ? 'No past trips' : 'No cancelled trips'} text={tab === 'upcoming' ? 'Pick a city and dates, and your next stay shows up here.' : undefined}>
            {tab === 'upcoming' && <Link to="/search" className="btn btn-primary">Find a stay</Link>}
          </Empty></div>
        )}
      </div>
    </div>
  );
}
