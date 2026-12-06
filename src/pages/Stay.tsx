import { useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { AMENITIES, freeUntil, KINDS, POLICIES, todayISO, type Amenity, type Kind, type Policy, type Quote, type RoomType, type StayCard as Card } from '../../shared/schema';
import { Cover } from '../components/Facade';
import { AMENITY_ICON, Icon } from '../components/Icon';
import { recent, SaveButton, SearchBar, StayCard, stayFromParams, stayQuery, type Stay as StayQ } from '../components/SearchBar';
import { Badge, LoadError, PageSkel, Rating, Stars } from '../components/ui';
import { dateOf, dayShort, money, money0, phone, plural, time12 } from '../lib/format';
import { useData, useSession } from '../lib/session';

type Hotel = {
  id: string; name: string; kind: Kind; stars: number; description: string; address: string; neighborhood: string; city: string; state: string; zip: string; phone: string;
  amenities: Amenity[]; policy: Policy; weekend_pct: number; checkin_time: string; checkout_time: string; status: string; look: number; owner_id: string; owner_name: string;
  rating: number | null; reviews: number; saved: boolean;
};
type Review = { id: string; rating: number; title: string; body: string; reply: string | null; created_at: number; first_name: string; city: string | null; nights: number; room_name: string };
type Data = { hotel: Hotel; stay: StayQ; rooms: (RoomType & { fits: boolean; quote: Quote | null })[]; photos: string[]; reviews: Review[]; histogram: { rating: number; n: number }[]; similar: Card[] };

export default function Stay() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { user, toast } = useSession();
  const nav = useNavigate();
  const { data, error, reload } = useData<Data>(`/stays/${id}?${params.toString()}`);
  const stay = stayFromParams(params);

  useEffect(() => {
    if (!data) return;
    const h = data.hotel;
    document.title = `${h.name}, ${h.city} | BookEasy`;
    recent.add({ id: h.id, name: h.name, city: `${h.city}, ${h.state}`, look: h.look, photo: data.photos[0] ?? null });
    return () => { document.title = 'BookEasy: find a room, book it, done'; };
  }, [data]);

  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  const { hotel: h, rooms, photos, reviews, histogram } = data;
  const available = rooms.filter((r) => r.fits);
  const cheapest = available.sort((a, b) => a.price_cents - b.price_cents)[0];
  const free = todayISO() < freeUntil(h.policy, data.stay.checkin);
  const totalReviews = histogram.reduce((s, x) => s + x.n, 0);
  const share = async () => { try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { toast('Copy the address bar to share'); } };
  const reserve = (r: RoomType) => nav(`/book?${stayQuery({ ...data.stay, city: undefined })}&hotel=${h.id}&room=${r.id}`);

  return (
    <div className="wrap page">
      {h.status !== 'live' && <div className="alert alert-info" style={{ marginBottom: 18 }}><Icon name="eye" /><span>Preview. This listing is {h.status === 'pending' ? 'waiting for review' : h.status} and guests cannot see it yet.</span></div>}
      <Link to={`/search?${stayQuery({ ...stay, city: h.city })}`} className="back"><Icon name="back" />Stays in {h.city}</Link>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="stay-head">
          <div className="row"><Badge status="kind" label={KINDS[h.kind]} /><Stars n={h.stars} /></div>
          <h1>{h.name}</h1>
          <div className="stay-meta">
            <span><Icon name="pin" />{h.address}, {h.neighborhood ? `${h.neighborhood}, ` : ''}{h.city}, {h.state} {h.zip}</span>
            <Rating rating={h.rating} reviews={h.reviews} />
          </div>
        </div>
        <div className="row no-print stay-acts">
          <button className="btn btn-ghost btn-sm" onClick={share}>Share</button>
          <SaveButton id={h.id} saved={h.saved} />
        </div>
      </div>

      <div className={`gallery ${photos.length > 1 ? 'multi' : 'single'}`}>
        {photos.length ? photos.slice(0, 3).map((p, i) => <div key={p} className="cover"><img src={`/api/photos/${p}`} alt={`${h.name} photo ${i + 1}`} loading={i ? 'lazy' : 'eager'} /></div>)
          : <Cover photo={null} look={h.look} id={h.id} name={h.name} />}
      </div>

      <div className="stay-grid">
        <div>
          <section aria-labelledby="about-t">
            <h2 id="about-t" className="h3">About this stay</h2>
            <p className="prose" style={{ marginTop: 10 }}>{h.description}</p>
          </section>
          <section className="sec" aria-labelledby="amen-t" style={{ marginTop: 36 }}>
            <h2 id="amen-t" className="h3" style={{ marginBottom: 14 }}>What this place offers</h2>
            <ul className="amen">{h.amenities.map((a) => <li key={a}><Icon name={AMENITY_ICON[a] ?? 'check'} />{AMENITIES[a]}</li>)}</ul>
          </section>

          <section className="sec" id="rooms" aria-labelledby="rooms-t" style={{ marginTop: 40 }}>
            <div className="sec-head"><div><h2 id="rooms-t">Choose your room</h2><p className="muted">Prices for {plural(data.stay.rooms, 'room')}, {dayShort(data.stay.checkin)} to {dayShort(data.stay.checkout)}. {h.weekend_pct > 0 ? `Friday and Saturday nights are ${h.weekend_pct}% higher.` : ''}</p></div></div>
            <div style={{ marginBottom: 16 }}><SearchBar compact initial={{ ...stay, city: h.city }} onSearch={(s) => setParams(new URLSearchParams(stayQuery({ ...s, city: undefined })), { replace: true })} /></div>
            <div className="panel">
              {rooms.length === 0 && <p className="pad muted">This hotel has no rooms listed yet.</p>}
              {rooms.map((r) => (
                <div key={r.id} className="room">
                  <div>
                    <h3>{r.name}</h3>
                    <div className="room-specs">
                      <span><Icon name="users" />Sleeps {r.guests}</span><span><Icon name="bed" />{r.beds} {r.bed_type.toLowerCase()} {r.beds === 1 ? 'bed' : 'beds'}</span>
                      <span><Icon name="size" />{r.size_sqft} sq ft</span><span><Icon name="bath" />{plural(r.bathrooms, 'bathroom')}</span>
                    </div>
                    {r.description && <p className="muted small" style={{ marginTop: 8 }}>{r.description}</p>}
                    <div className="stack-sm" style={{ marginTop: 10 }}>
                      {r.breakfast === 1 && <span className="room-perk"><Icon name="coffee" />Breakfast included</span>}
                      {free && <span className="room-perk"><Icon name="check" />Free cancellation until {dayShort(freeUntil(h.policy, data.stay.checkin))}</span>}
                    </div>
                  </div>
                  <div className="room-buy">
                    {r.quote ? (
                      <>
                        <span><strong className="num">{money0(Math.round(r.quote.room_cents / r.quote.nights / data.stay.rooms))}</strong> <span className="muted">a night</span></span>
                        <span className="muted small num">{money(r.quote.total_cents)} total with taxes and fees</span>
                        {r.rooms_left! <= 3 && <span className="err">Only {plural(r.rooms_left!, 'room')} left</span>}
                        <button className="btn btn-primary" onClick={() => reserve(r)} disabled={user?.id === h.owner_id || h.status !== 'live'}>Reserve</button>
                      </>
                    ) : (
                      <><span className="muted small">{r.rooms_left! < data.stay.rooms ? 'Not available for these dates' : `Fits up to ${r.guests * data.stay.rooms} guests. Add a room.`}</span></>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sec" id="policies" aria-labelledby="pol-t" style={{ marginTop: 40 }}>
            <h2 id="pol-t" className="h3" style={{ marginBottom: 14 }}>House rules and policies</h2>
            <ul className="policy-list">
              <li><Icon name="clock" /><span>Check in from {time12(h.checkin_time)}. Check out by {time12(h.checkout_time)}.</span></li>
              <li><Icon name="calendar" /><span><strong>{POLICIES[h.policy].label} cancellation.</strong> {POLICIES[h.policy].text}</span></li>
              <li><Icon name="paw" /><span>{h.amenities.includes('pets') ? 'Pets are welcome. Tell the hotel when you book.' : 'Pets are not allowed, except service animals.'}</span></li>
              <li><Icon name="chat" /><span>Questions before you book? Call {phone(h.phone)}. After you book, message {h.owner_name} and the team from your trip page.</span></li>
            </ul>
          </section>

          <section className="sec" id="reviews" aria-labelledby="rev-t" style={{ marginTop: 40 }}>
            <div className="sec-head"><h2 id="rev-t">Guest reviews</h2>{h.rating !== null && <Rating rating={h.rating} reviews={h.reviews} />}</div>
            {totalReviews > 0 ? (
              <>
                <div className="hist panel pad" style={{ marginBottom: 16 }}>
                  {histogram.map((x) => <div key={x.rating} className="hist-r"><span>{x.rating} {x.rating === 1 ? 'star' : 'stars'}</span><span className="hist-bar"><span style={{ width: `${(x.n / totalReviews) * 100}%` }} /></span><span className="num muted">{x.n}</span></div>)}
                </div>
                <div className="reviews">
                  {reviews.map((r) => (
                    <article key={r.id} className="review panel">
                      <div className="review-top"><div><strong>{r.title}</strong><p className="muted small">{r.first_name}{r.city ? ` from ${r.city}` : ''}, {plural(r.nights, 'night')} in a {r.room_name.toLowerCase()}</p></div><span className="rating-n num">{r.rating}.0</span></div>
                      <p>{r.body}</p>
                      <p className="muted small">{dateOf(r.created_at)}</p>
                      {r.reply && <div className="review-reply"><strong>Reply from the hotel</strong><p>{r.reply}</p></div>}
                    </article>
                  ))}
                </div>
              </>
            ) : <p className="muted">No reviews yet. Guests can review after they check out.</p>}
          </section>

          {data.similar.length > 0 && (
            <section className="sec" aria-labelledby="sim-t" style={{ marginTop: 40 }}>
              <h2 id="sim-t" style={{ marginBottom: 16 }}>More stays in {h.city}</h2>
              <div className="cards three">{data.similar.map((s) => <StayCard key={s.id} h={s} stay={data.stay} />)}</div>
            </section>
          )}
        </div>

        <aside className="aside-sticky no-print" aria-label="Price summary">
          <div className="panel pad stack">
            {cheapest?.quote ? (
              <>
                <div><span className="muted small">From</span><p><strong className="num" style={{ fontFamily: 'var(--display)', fontSize: '1.8rem' }}>{money0(Math.round(cheapest.quote.room_cents / cheapest.quote.nights / data.stay.rooms))}</strong> <span className="muted">a night</span></p></div>
                <div className="lines">
                  <div><span>{dayShort(data.stay.checkin)} to {dayShort(data.stay.checkout)}</span><span>{plural(cheapest.quote.nights, 'night')}</span></div>
                  <div><span>Guests and rooms</span><span>{data.stay.guests}, {data.stay.rooms}</span></div>
                  <div className="total"><span>Total from</span><span className="num">{money(cheapest.quote.total_cents)}</span></div>
                </div>
                {free && <div className="alert alert-ok"><Icon name="check" /><span>Free cancellation until {dayShort(freeUntil(h.policy, data.stay.checkin))}</span></div>}
                <a href="#rooms" className="btn btn-primary btn-block">See rooms</a>
              </>
            ) : <><p><strong>No rooms for these dates</strong></p><p className="muted small">Try other dates or fewer rooms.</p><a href="#rooms" className="btn btn-ghost btn-block">Change dates</a></>}
          </div>
        </aside>
      </div>
    </div>
  );
}
