import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AMENITIES, BED_TYPES, KINDS, LIMITS, POLICIES, US_STATES, type Amenity, type RoomType } from '../../shared/schema';
import { AMENITY_ICON, Icon } from '../components/Icon';
import { Badge, Button, Dialog, Empty, Field, FormError, LoadError, PageHead, PageSkel } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { money0, plural } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Hotel = {
  id: string; name: string; kind: string; stars: number; description: string; address: string; neighborhood: string; city: string; state: string; zip: string; phone: string;
  amenities: Amenity[]; policy: string; weekend_pct: number; checkin_time: string; checkout_time: string; status: string; review_note: string | null; rooms: RoomType[]; photos: string[];
};
const BLANK = { name: '', kind: 'hotel', stars: 3, description: '', address: '', neighborhood: '', city: '', state: '', zip: '', phone: '', amenities: ['wifi'] as Amenity[], policy: 'moderate', weekend_pct: 0, checkin_time: '15:00', checkout_time: '11:00' };

export function ListingEdit() {
  const user = useRequire(['owner', 'admin']);
  const { id } = useParams();
  const { data, error, reload } = useData<Hotel>(user && id ? `/host/hotels/${id}` : null);
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!user || (id && !data)) return <PageSkel />;
  return <Editor key={data?.id ?? 'new'} h={data} reload={reload} />;
}

function Editor({ h, reload }: { h?: Hotel; reload: () => void }) {
  const nav = useNavigate();
  const { toast } = useSession();
  const [f, setF] = useState(() => (h ? { ...BLANK, ...h } : BLANK));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof BLANK) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const toggle = (a: Amenity) => setF({ ...f, amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a] });

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg(null);
    const payload = Object.fromEntries(Object.keys(BLANK).map((k) => [k, f[k as keyof typeof BLANK]]));
    try {
      if (h) { const r = await api<{ status: string }>(`/host/hotels/${h.id}`, payload, 'PUT'); toast(r.status === 'pending' && h.status === 'rejected' ? 'Saved and sent back for review' : 'Listing saved'); reload(); }
      else { const r = await api<{ id: string }>('/host/hotels', payload); toast('Listing created. Now add rooms and photos.'); nav(`/host/listings/${r.id}`, { replace: true }); }
    } catch (x) { const er = x as ApiError; setErrs(er.fields ?? {}); setMsg(er.message); document.querySelector('.alert-err')?.scrollIntoView({ block: 'center' }); }
    finally { setBusy(false); }
  };
  const pause = async (action: 'pause' | 'resume') => {
    try { await api(`/host/hotels/${h!.id}/${action}`, {}); toast(action === 'pause' ? 'Listing paused. It is hidden from search.' : 'Listing is live again'); reload(); }
    catch (x) { toast((x as Error).message); }
  };

  return (
    <div className="wrap page">
      <PageHead title={h ? <span className="row" style={{ gap: 12 }}>{h.name}{h.status !== 'pending' && <Badge status={h.status} />}</span> : 'Add a listing'} back={{ to: '/host/listings', label: 'Listings' }} sub={h ? undefined : 'Start with the basics. You add rooms and photos on the next step.'}>
        {h?.status === 'live' && <Link to={`/stays/${h.id}`} className="btn btn-ghost btn-sm"><Icon name="eye" />View as guest</Link>}
        {h?.status === 'live' && <button className="btn btn-ghost btn-sm" onClick={() => pause('pause')}>Pause listing</button>}
        {h?.status === 'paused' && <button className="btn btn-primary btn-sm" onClick={() => pause('resume')}>Make it live again</button>}
      </PageHead>
      {h?.status === 'rejected' && h.review_note && <div className="alert alert-err" style={{ marginBottom: 18 }}><Icon name="info" /><span><strong>Our review asked for a change:</strong> {h.review_note}. Save your fixes and it goes back to review.</span></div>}
      {h?.status === 'pending' && <div className="alert alert-info" style={{ marginBottom: 18 }}><Icon name="clock" /><span>Waiting for review. {h.rooms.length ? 'We usually finish within a day.' : 'Add at least one room type so we can review it.'}</span></div>}

      <div className={h ? 'split' : ''}>
        <form className="panel pad" onSubmit={save} noValidate>
          <FormError msg={msg} />
          <section className="form-sec" aria-labelledby="ab-t">
            <h2 id="ab-t">About the property</h2>
            <Field id="name" label="Name" error={errs.name}><input id="name" className="input" value={f.name} onChange={set('name')} /></Field>
            <div className="grid2">
              <Field id="kind" label="Type" error={errs.kind}><select id="kind" className="input" value={f.kind} onChange={set('kind')}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <Field id="stars" label="Star rating" error={errs.stars}><select id="stars" className="input" value={f.stars} onChange={set('stars')}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{plural(n, 'star')}</option>)}</select></Field>
            </div>
            <Field id="description" label="Description" error={errs.description} hint="What guests should know: the feel, the rooms, what is nearby. At least 40 characters."><textarea id="description" className="input" rows={5} value={f.description} onChange={set('description')} /></Field>
          </section>
          <section className="form-sec" aria-labelledby="loc-t">
            <h2 id="loc-t">Location and contact</h2>
            <Field id="address" label="Street address" error={errs.address}><input id="address" className="input" value={f.address} onChange={set('address')} /></Field>
            <div className="grid2">
              <Field id="neighborhood" label="Neighborhood (optional)" error={errs.neighborhood}><input id="neighborhood" className="input" value={f.neighborhood} onChange={set('neighborhood')} /></Field>
              <Field id="city" label="City" error={errs.city}><input id="city" className="input" value={f.city} onChange={set('city')} /></Field>
            </div>
            <div className="grid3">
              <Field id="state" label="State" error={errs.state}><select id="state" className="input" value={f.state} onChange={set('state')}><option value="">Choose</option>{US_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field id="zip" label="ZIP code" error={errs.zip}><input id="zip" className="input" inputMode="numeric" maxLength={5} value={f.zip} onChange={set('zip')} /></Field>
              <Field id="phone" label="Front desk phone" error={errs.phone}><input id="phone" className="input" type="tel" value={f.phone} onChange={set('phone')} /></Field>
            </div>
          </section>
          <section className="form-sec" aria-labelledby="am-t">
            <h2 id="am-t">Amenities</h2>
            <div className="checks">{(Object.keys(AMENITIES) as Amenity[]).map((a) => (
              <label key={a} className="check"><input type="checkbox" checked={f.amenities.includes(a)} onChange={() => toggle(a)} /><span className="row" style={{ gap: 6 }}><Icon name={AMENITY_ICON[a] ?? 'check'} />{AMENITIES[a]}</span></label>
            ))}</div>
          </section>
          <section className="form-sec" aria-labelledby="ru-t">
            <h2 id="ru-t">Rules and pricing</h2>
            <Field id="policy" label="Cancellation policy" error={errs.policy} hint={POLICIES[f.policy as keyof typeof POLICIES].text}>
              <select id="policy" className="input" value={f.policy} onChange={set('policy')}>{Object.entries(POLICIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
            <div className="grid3">
              <Field id="checkin_time" label="Check in from" error={errs.checkin_time}><input id="checkin_time" className="input" type="time" value={f.checkin_time} onChange={set('checkin_time')} /></Field>
              <Field id="checkout_time" label="Check out by" error={errs.checkout_time}><input id="checkout_time" className="input" type="time" value={f.checkout_time} onChange={set('checkout_time')} /></Field>
              <Field id="weekend_pct" label="Weekend price change" error={errs.weekend_pct} hint="Extra percent on Friday and Saturday nights"><input id="weekend_pct" className="input" type="number" min={0} max={100} value={f.weekend_pct} onChange={set('weekend_pct')} /></Field>
            </div>
          </section>
          <div className="form-sec actions"><Button busy={busy}>{h ? 'Save listing' : 'Create listing'}</Button></div>
        </form>
        {h && <div className="stack"><Rooms h={h} reload={reload} /><Photos h={h} reload={reload} /></div>}
      </div>
    </div>
  );
}

function Rooms({ h, reload }: { h: Hotel; reload: () => void }) {
  const [edit, setEdit] = useState<RoomType | 'new' | null>(null);
  return (
    <section className="panel" aria-labelledby="rt-t">
      <div className="pad row between" style={{ paddingBottom: 8 }}><h2 id="rt-t" className="h3">Room types</h2><button className="btn btn-ghost btn-sm" onClick={() => setEdit('new')}><Icon name="plus" />Add room type</button></div>
      {h.rooms.length ? <div className="list-rows">{h.rooms.map((r) => (
        <button key={r.id} className="lrow lrow-btn" onClick={() => setEdit(r)}>
          <span className="room-ic" aria-hidden="true"><Icon name="bed" /></span>
          <span><span className="lrow-t block">{r.name}</span><span className="lrow-s">{plural(r.count, 'room')}, sleeps {r.guests}, {r.beds} {r.bed_type.toLowerCase()} {r.beds === 1 ? 'bed' : 'beds'}{r.breakfast ? ', breakfast' : ''}</span></span>
          <span className="lrow-end"><strong className="num">{money0(r.price_cents)}</strong>{!r.active && <Badge status="paused" label="Hidden" />}</span>
        </button>
      ))}</div> : <Empty icon="bed" title="No rooms yet" text="Add each kind of room you rent, with its price and how many you have." />}
      {edit && <RoomDialog hotelId={h.id} room={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
    </section>
  );
}

function RoomDialog({ hotelId, room, onClose, onDone }: { hotelId: string; room: RoomType | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [f, setF] = useState({
    name: room?.name ?? '', description: room?.description ?? '', price: room ? String(room.price_cents / 100) : '', count: room?.count ?? 5, beds: room?.beds ?? 1, bed_type: room?.bed_type ?? 'Queen',
    guests: room?.guests ?? 2, size_sqft: room?.size_sqft ?? 300, bathrooms: room?.bathrooms ?? 1, breakfast: !!room?.breakfast, active: room ? !!room.active : true,
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setErrs({});
    try { await api(room ? `/host/hotels/${hotelId}/rooms/${room.id}` : `/host/hotels/${hotelId}/rooms`, f, room ? 'PUT' : 'POST'); toast(room ? 'Room type saved' : 'Room type added'); onDone(); }
    catch (x) { const er = x as ApiError; setErrs(Object.keys(er.fields ?? {}).length ? er.fields : { name: er.message }); } finally { setBusy(false); }
  };
  return (
    <Dialog title={room ? `Edit ${room.name}` : 'Add a room type'} onClose={onClose} wide>
      <Field id="r-name" label="Name" error={errs.name}><input id="r-name" className="input" value={f.name} onChange={set('name')} placeholder="Deluxe king" /></Field>
      <Field id="r-desc" label="Description (optional)" error={errs.description}><textarea id="r-desc" className="input" rows={2} value={f.description} onChange={set('description')} /></Field>
      <div className="grid3">
        <Field id="r-price" label="Price a night" error={errs.price} hint="In US dollars"><input id="r-price" className="input" inputMode="decimal" value={f.price} onChange={set('price')} placeholder="149" /></Field>
        <Field id="r-count" label="How many rooms" error={errs.count}><input id="r-count" className="input" type="number" min={1} value={f.count} onChange={set('count')} /></Field>
        <Field id="r-guests" label="Sleeps" error={errs.guests}><input id="r-guests" className="input" type="number" min={1} max={10} value={f.guests} onChange={set('guests')} /></Field>
      </div>
      <div className="grid3">
        <Field id="r-beds" label="Beds" error={errs.beds}><input id="r-beds" className="input" type="number" min={1} max={6} value={f.beds} onChange={set('beds')} /></Field>
        <Field id="r-bt" label="Bed type" error={errs.bed_type}><select id="r-bt" className="input" value={f.bed_type} onChange={set('bed_type')}>{BED_TYPES.map((b) => <option key={b}>{b}</option>)}</select></Field>
        <Field id="r-size" label="Size in sq ft" error={errs.size_sqft}><input id="r-size" className="input" type="number" min={80} value={f.size_sqft} onChange={set('size_sqft')} /></Field>
      </div>
      <Field id="r-bath" label="Bathrooms" error={errs.bathrooms} className="narrow-f"><input id="r-bath" className="input" type="number" min={1} max={4} value={f.bathrooms} onChange={set('bathrooms')} /></Field>
      <label className="check"><input type="checkbox" checked={f.breakfast} onChange={(e) => setF({ ...f, breakfast: e.target.checked })} /><span>Breakfast included</span></label>
      {room && <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><span>Show this room to guests</span></label>}
      <div className="actions"><button className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy} onClick={save}>{room ? 'Save room type' : 'Add room type'}</Button></div>
    </Dialog>
  );
}

// Shrinks a photo in the browser so uploads stay small.
function resize(file: File): Promise<string> {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => fail(new Error('That file is not an image we can read.'));
    img.src = URL.createObjectURL(file);
  });
}

function Photos({ h, reload }: { h: Hotel; reload: () => void }) {
  const { toast } = useSession();
  const [busy, setBusy] = useState(false);
  const add = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, LIMITS.maxPhotos - h.photos.length);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try { for (const file of files) await api(`/host/hotels/${h.id}/photos`, { data: await resize(file) }); toast(files.length > 1 ? 'Photos added' : 'Photo added'); reload(); }
    catch (x) { toast((x as Error).message); reload(); } finally { setBusy(false); }
  };
  const act = async (pid: string, what: 'cover' | 'delete') => {
    try { await api(`/host/hotels/${h.id}/photos/${pid}${what === 'cover' ? '/cover' : ''}`, what === 'cover' ? {} : undefined, what === 'cover' ? 'POST' : 'DELETE'); reload(); }
    catch (x) { toast((x as Error).message); }
  };
  return (
    <section className="panel pad stack" aria-labelledby="ph-t">
      <div className="row between"><h2 id="ph-t" className="h3">Photos</h2><span className="muted small">{h.photos.length} of {LIMITS.maxPhotos}</span></div>
      <p className="muted small">The first photo is the cover in search. Without photos, guests see a drawing of your building.</p>
      <div className="photos">
        {h.photos.map((p, i) => (
          <div key={p} className="photo">
            <img src={`/api/photos/${p}`} alt={`${h.name}, photo ${i + 1}`} loading="lazy" />
            <div className="photo-bar">
              {i === 0 ? <span className="badge b-blue">Cover</span> : <button className="btn btn-ghost" onClick={() => act(p, 'cover')}>Make cover</button>}
              <button className="btn btn-ghost" onClick={() => act(p, 'delete')} aria-label={`Remove photo ${i + 1}`}><Icon name="trash" /></button>
            </div>
          </div>
        ))}
        {h.photos.length < LIMITS.maxPhotos && (
          <label className="photo-add">{busy ? 'Uploading' : <><Icon name="image" /><span>Add photos</span></>}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={add} /></label>
        )}
      </div>
    </section>
  );
}
