import type { SessionUser } from '../env';
import { notFound } from './http';
import { esc, facts } from './mail';

export type BookingRow = {
  id: string; ref: string; hotel_id: string; room_type_id: string; room_name: string; user_id: string; checkin: string; checkout: string; nights: number;
  rooms: number; guests: number; guest_name: string; guest_email: string; guest_phone: string; billing_address: string; billing_city: string;
  billing_state: string; billing_zip: string; arrival: string | null; requests: string | null; policy: 'flexible' | 'moderate' | 'strict';
  promo_code: string | null; room_cents: number; discount_cents: number; fee_cents: number; tax_cents: number; total_cents: number;
  status: 'confirmed' | 'checked_in' | 'completed' | 'cancelled'; cancelled_by: string | null; cancel_reason: string | null; refund_cents: number;
  created_at: number; updated_at: number;
  hotel_name: string; hotel_city: string; hotel_state: string; hotel_address: string; hotel_phone: string; hotel_look: number; hotel_photo: string | null;
  owner_id: string; checkin_time: string; checkout_time: string; weekend_pct: number; capacity: number; price_cents: number;
};

export const BOOKING_LIST_COLS = `b.id, b.ref, b.hotel_id, b.room_name, b.checkin, b.checkout, b.nights, b.rooms, b.guests, b.status, b.policy, b.guest_name, b.guest_email,
  b.guest_phone, b.total_cents, b.refund_cents, b.created_at, h.name AS hotel_name, h.city AS hotel_city, h.state AS hotel_state, h.look AS hotel_look,
  (SELECT id FROM photos p WHERE p.hotel_id = h.id ORDER BY position LIMIT 1) AS hotel_photo`;

export async function loadBooking(db: D1Database, id: string, user: SessionUser) {
  const b = await db.prepare(`SELECT b.*, h.name AS hotel_name, h.city AS hotel_city, h.state AS hotel_state, h.address AS hotel_address, h.phone AS hotel_phone,
      h.look AS hotel_look, h.owner_id, h.checkin_time, h.checkout_time, h.weekend_pct, rt.count AS capacity, rt.price_cents,
      (SELECT id FROM photos p WHERE p.hotel_id = h.id ORDER BY position LIMIT 1) AS hotel_photo
    FROM bookings b JOIN hotels h ON h.id = b.hotel_id JOIN room_types rt ON rt.id = b.room_type_id WHERE b.id = ? OR b.ref = ?`).bind(id, id).first<BookingRow>();
  if (!b || (b.user_id !== user.id && b.owner_id !== user.id && user.role !== 'admin')) throw notFound('That booking');
  return b;
}

const dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const day = (iso: string) => dayFmt.format(new Date(iso + 'T00:00:00Z'));
export const usd = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100);

export const bookingFacts = (b: Pick<BookingRow, 'ref' | 'hotel_name' | 'room_name' | 'checkin' | 'checkout' | 'nights' | 'rooms' | 'guests' | 'total_cents'>) => facts([
  ['Booking', b.ref], ['Hotel', b.hotel_name], ['Room', `${b.rooms} x ${b.room_name}`], ['Check in', day(b.checkin)], ['Check out', day(b.checkout)],
  ['Guests', String(b.guests)], ['Total', usd(b.total_cents)],
]);

export const tripLink = (b: { id: string }) => `/trips/${b.id}`;
export const html = (p: string, b?: Parameters<typeof bookingFacts>[0]) => `<p>${esc(p)}</p>${b ? bookingFacts(b) : ''}`;

export function makeRef() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(6));
  return 'BE-' + Array.from(r, (x) => A[x % A.length]).join('');
}
