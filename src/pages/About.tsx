import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { LIMITS, POLICIES } from '../../shared/schema';
import { Icon, type IconName } from '../components/Icon';
import { PageHead } from '../components/ui';

const STEPS: [IconName, string, string][] = [
  ['search', 'Search', 'Pick a city and your dates. Filter by price, stars, rating, breakfast, free cancellation and amenities.'],
  ['bed', 'Choose a room', 'Every hotel lists its room types with the real price for your dates, weekend rates included, and how many are left.'],
  ['shield', 'Book', 'Fill in who is staying and pay. You see the room price, the service fee and taxes before you book, never after.'],
  ['chat', 'Stay', 'Change dates, cancel, message the hotel and keep your receipt in Trips. After checkout, leave a review.'],
];

export default function About() {
  const { hash } = useLocation();
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  return (
    <div className="wrap page narrow">
      <PageHead title="How BookEasy works" sub="Find a room, book it, done. Here is what happens along the way." />
      <ol className="steps">
        {STEPS.map(([icon, t, d]) => <li key={t}><span className="why-ic"><Icon name={icon} /></span><div><h2 className="h3">{t}</h2><p className="muted">{d}</p></div></li>)}
      </ol>

      <section className="sec" id="policies" aria-labelledby="pol-t">
        <h2 id="pol-t">Cancellation rules</h2>
        <p className="muted" style={{ marginTop: 6 }}>Each hotel picks one of three policies. You see it on the hotel page, at checkout and on your trip.</p>
        <div className="panel" style={{ marginTop: 16 }}>
          <table className="tbl">
            <thead><tr><th>Policy</th><th>Free until</th><th>After that</th></tr></thead>
            <tbody>{Object.values(POLICIES).map((p) => (
              <tr key={p.label}><td className="main"><strong>{p.label}</strong></td><td data-l="Free until">{p.days} {p.days === 1 ? 'day' : 'days'} before check in</td><td data-l="After that">{p.label === 'Strict' ? 'No refund' : 'Everything back except the first night'}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <ul className="policy-list" style={{ marginTop: 16 }}>
          <li><Icon name="check" />Cancel or change from Trips any time before check in. Refunds go back to the card you paid with.</li>
          <li><Icon name="check" />If a hotel cancels on you, you always get a full refund.</li>
          <li><Icon name="check" />Changing dates or rooms charges or refunds only the difference. Promo codes do not carry over.</li>
          <li><Icon name="info" />Stays can be up to {LIMITS.maxNights} nights and booked up to {LIMITS.maxDaysAhead} days ahead.</li>
        </ul>
      </section>

      <section className="sec" aria-labelledby="fee-t">
        <h2 id="fee-t">Fees</h2>
        <p style={{ marginTop: 6 }}>Guests pay a {Math.round(LIMITS.feeRate * 100)}% service fee on the room price, plus {Math.round(LIMITS.taxRate * 100)}% taxes. Hotels list for free and keep the full room price.</p>
      </section>

      <section className="sec" aria-labelledby="host-t">
        <h2 id="host-t">For hotels</h2>
        <p style={{ marginTop: 6 }}>Add your property, room types and photos. Our team checks each new listing, usually within a day. Then you get a calendar of bookings, check in guests, reply to reviews and see what you earned.</p>
        <div className="row" style={{ marginTop: 14 }}><Link to="/signup?role=owner" className="btn btn-primary">List your hotel</Link><Link to="/search" className="btn btn-ghost">Browse stays</Link></div>
      </section>

      <section className="sec" aria-labelledby="demo-t">
        <h2 id="demo-t">About this site</h2>
        <p style={{ marginTop: 6 }}>BookEasy started as my master's project. Payments are a demo and no card is charged. The demo accounts reset every night, so feel free to book, cancel and approve things.</p>
      </section>
    </div>
  );
}
