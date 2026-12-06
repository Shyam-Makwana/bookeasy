import { z } from 'zod';

export const LIMITS = {
  maxNights: 30,
  maxDaysAhead: 180,
  maxRooms: 9,
  feeRate: 0.06,
  taxRate: 0.09,
  sessionMs: 7 * 86400_000,
  codeMs: 10 * 60_000,
  lockMs: 15 * 60_000,
  maxFailedLogins: 5,
  maxPhotos: 6,
  maxPhotoBytes: 1_500_000,
} as const;

export const AMENITIES = {
  wifi: 'Free wifi', breakfast: 'Breakfast available', parking: 'Free parking', pool: 'Pool', gym: 'Fitness center', spa: 'Spa',
  restaurant: 'Restaurant', bar: 'Bar', ac: 'Air conditioning', pets: 'Pets allowed', kitchen: 'Kitchenette', workspace: 'Desk for work',
  accessible: 'Step free access', laundry: 'Laundry', shuttle: 'Airport shuttle', ev: 'EV charging', tv: 'TV',
} as const;
export type Amenity = keyof typeof AMENITIES;
const AMENITY_KEYS = Object.keys(AMENITIES) as [Amenity, ...Amenity[]];

export const POLICIES = {
  flexible: { label: 'Flexible', days: 1, text: 'Free cancellation until 1 day before check in. After that, the first night is not refunded.' },
  moderate: { label: 'Moderate', days: 5, text: 'Free cancellation until 5 days before check in. After that, the first night is not refunded.' },
  strict: { label: 'Strict', days: 14, text: 'Free cancellation until 14 days before check in. After that, the stay is not refunded.' },
} as const;
export type Policy = keyof typeof POLICIES;
export const KINDS = { hotel: 'Hotel', inn: 'Inn', resort: 'Resort', apartment: 'Apartment', boutique: 'Boutique hotel' } as const;
export type Kind = keyof typeof KINDS;
export const BED_TYPES = ['King', 'Queen', 'Double', 'Twin', 'Sofa bed'] as const;

export const US_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'] as const;

const COMMON = ['password', 'password1', 'password123', '1234567890', 'qwertyuiop', 'iloveyou12', 'letmein123', 'welcome123', 'bookeasy12', 'abcdefghij'];

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, min > 1 ? `${label} needs at least ${min} characters` : `Enter ${label.toLowerCase()}`).max(max, `${label} is too long`);

export const email = z.string().trim().toLowerCase().email('Enter a valid email');
export const password = z.string().min(10, 'Use at least 10 characters').max(200)
  .refine((p) => !COMMON.includes(p.toLowerCase()), 'This password is too common');
const phone = z.string().trim().transform((s) => s.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')).refine((s) => s.length === 10, 'Enter a 10 digit US phone number');
const zip = z.string().trim().regex(/^\d{5}$/, 'Enter a 5 digit ZIP code');
const state = z.enum(US_STATES, { message: 'Pick a state' });
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');
const int = (min: number, max: number, label: string) => z.coerce.number().int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} can be at most ${max}`);
const time = z.string().regex(/^\d{2}:\d{2}$/, 'Pick a time');

const dollars = (minC: number, maxC: number) => z.union([z.string(), z.number()]).transform((v, ctx) => {
  const s = String(v).replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) { ctx.addIssue({ code: 'custom', message: 'Enter a price like 129 or 129.50' }); return z.NEVER; }
  const cents = Math.round(Number(s) * 100);
  if (cents < minC || cents > maxC) { ctx.addIssue({ code: 'custom', message: `Price must be between $${minC / 100} and $${(maxC / 100).toLocaleString('en-US')}` }); return z.NEVER; }
  return cents;
});

export const signupSchema = z.object({ role: z.enum(['guest', 'owner']), first_name: text(1, 40, 'First name'), last_name: text(1, 40, 'Last name'), email, password });
export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password') });
export const codeSchema = z.object({ challenge: z.string().min(10), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digit code') });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20), password });
export const profileSchema = z.object({
  first_name: text(1, 40, 'First name'), last_name: text(1, 40, 'Last name'),
  phone: z.union([z.literal(''), phone]).optional().transform((s) => s || null),
  city: z.string().trim().max(60).optional().transform((s) => s || null),
  newsletter: z.boolean(),
});
export const passwordChangeSchema = z.object({ current: z.string().min(1, 'Enter your current password'), next: password });

export const staySchema = z.object({ checkin: isoDate, checkout: isoDate, rooms: int(1, LIMITS.maxRooms, 'Rooms'), guests: int(1, 40, 'Guests') });
export const bookingSchema = staySchema.extend({
  hotel_id: z.string().min(1),
  room_type_id: z.string().min(1),
  guest_name: text(2, 80, 'Name'),
  guest_email: email,
  guest_phone: phone,
  billing_address: text(3, 120, 'Street address'),
  billing_city: text(2, 60, 'City'),
  billing_state: state,
  billing_zip: zip,
  arrival: z.string().trim().max(20).optional().transform((s) => s || null),
  requests: z.string().trim().max(400, 'Keep requests under 400 characters').optional().transform((s) => s || null),
  promo: z.string().trim().toUpperCase().max(20).optional().transform((s) => s || null),
});
export const changeSchema = staySchema.extend({ room_type_id: z.string().min(1) });
export const cancelSchema = z.object({ reason: z.string().trim().max(300).optional() });
export const ownerCancelSchema = z.object({ reason: z.string().trim().min(5, 'Tell the guest why (5 characters or more)').max(300) });
export const reviewSchema = z.object({
  rating: int(1, 5, 'Rating'),
  title: z.string().trim().min(3, 'Add a short title').max(80, 'Keep the title under 80 characters'),
  body: z.string().trim().min(10, 'Write at least 10 characters').max(1000, 'Keep it under 1000 characters'),
});
export const replySchema = z.object({ reply: z.string().trim().min(5, 'Write at least 5 characters').max(600, 'Keep it under 600 characters') });
export const messageSchema = z.object({ body: z.string().trim().min(1, 'Write a message').max(1000, 'Keep it under 1000 characters') });
export const subscribeSchema = z.object({ email });
export const rejectSchema = z.object({ note: z.string().trim().min(5, 'Tell the owner what to fix (5 characters or more)').max(300) });

export const hotelSchema = z.object({
  name: text(3, 80, 'Hotel name'),
  kind: z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]),
  stars: int(1, 5, 'Stars'),
  description: text(40, 1500, 'Description'),
  address: text(3, 120, 'Street address'),
  neighborhood: z.string().trim().max(60).optional().transform((s) => s || ''),
  city: text(2, 40, 'City'),
  state,
  zip,
  phone,
  amenities: z.array(z.enum(AMENITY_KEYS)).max(AMENITY_KEYS.length),
  policy: z.enum(['flexible', 'moderate', 'strict']),
  weekend_pct: int(0, 100, 'Weekend price change'),
  checkin_time: time,
  checkout_time: time,
});

export const roomTypeSchema = z.object({
  name: text(3, 60, 'Room name'),
  description: z.string().trim().max(300, 'Keep it under 300 characters').optional().transform((s) => s || ''),
  price: dollars(20_00, 5_000_00),
  count: int(1, 500, 'Number of rooms'),
  beds: int(1, 6, 'Beds'),
  bed_type: z.enum(BED_TYPES),
  guests: int(1, 10, 'Guests'),
  size_sqft: int(80, 5000, 'Room size'),
  bathrooms: int(1, 4, 'Bathrooms'),
  breakfast: z.boolean(),
  active: z.boolean().optional().default(true),
});

export const promoSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,16}$/, 'Use 4 to 16 letters or numbers'),
  description: text(3, 120, 'Description'),
  type: z.enum(['percent', 'amount']),
  value: z.coerce.number().positive('Enter a value above zero'),
  min: z.coerce.number().min(0).optional().default(0),
  max_uses: z.union([z.literal(''), z.coerce.number().int().min(1)]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  expires_on: z.union([z.literal(''), isoDate]).optional().transform((v) => v || null),
}).refine((d) => d.type !== 'percent' || d.value <= 50, { path: ['value'], message: 'Percent off can be at most 50' });

export type Role = 'guest' | 'owner' | 'admin';
export type Me = {
  id: string; email: string; role: Role; first_name: string; last_name: string; phone: string | null; city: string | null;
  status: 'active' | 'suspended'; newsletter: number; email_verified: number; is_demo: number;
};

export type Quote = { nights: number; room_cents: number; discount_cents: number; fee_cents: number; tax_cents: number; total_cents: number; per_night: { night: string; cents: number }[] };
export type RoomType = {
  id: string; name: string; description: string; price_cents: number; count: number; beds: number; bed_type: string; guests: number;
  size_sqft: number; bathrooms: number; breakfast: number; active: number; rooms_left?: number; quote?: Quote | null;
};
export type StayCard = {
  id: string; name: string; kind: Kind; stars: number; neighborhood: string; city: string; state: string; policy: Policy; amenities: Amenity[];
  look: number; photo: string | null; rating: number | null; reviews: number; from_cents: number | null; rooms_left: number | null;
  total_cents: number | null; breakfast: boolean; saved?: boolean;
};
export type BookingStatus = 'confirmed' | 'checked_in' | 'completed' | 'cancelled';
export type Booking = {
  id: string; ref: string; hotel_id: string; hotel_name: string; hotel_city: string; hotel_state: string; hotel_look: number; hotel_photo: string | null;
  room_name: string; checkin: string; checkout: string; nights: number; rooms: number; guests: number; status: BookingStatus; policy: Policy;
  guest_name: string; guest_email: string; guest_phone: string; total_cents: number; refund_cents: number; created_at: number; reviewed?: number; unread?: number;
};

export const todayISO = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86400_000).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400_000).toISOString().slice(0, 10);
export const nightsBetween = (checkin: string, checkout: string) =>
  Math.round((Date.parse(checkout + 'T00:00:00Z') - Date.parse(checkin + 'T00:00:00Z')) / 86400_000);
const isWeekend = (iso: string) => { const d = new Date(iso + 'T00:00:00Z').getUTCDay(); return d === 5 || d === 6; };

// Friday and Saturday nights cost weekend_pct more. A discount comes off the rooms before fee and tax.
export function quote(price_cents: number, rooms: number, checkin: string, checkout: string, weekend_pct = 0, discount = 0): Quote {
  const per_night: Quote['per_night'] = [];
  for (let d = checkin; d < checkout; d = addDays(d, 1)) per_night.push({ night: d, cents: Math.round(price_cents * (isWeekend(d) ? 1 + weekend_pct / 100 : 1)) });
  const room_cents = per_night.reduce((s, n) => s + n.cents, 0) * rooms;
  const discount_cents = Math.min(discount, room_cents);
  const base = room_cents - discount_cents;
  const fee_cents = Math.round(base * LIMITS.feeRate);
  const tax_cents = Math.round(base * LIMITS.taxRate);
  return { nights: per_night.length, room_cents, discount_cents, fee_cents, tax_cents, total_cents: base + fee_cents + tax_cents, per_night };
}

export const promoDiscount = (p: { percent_off: number | null; amount_off_cents: number | null }, room_cents: number) =>
  p.percent_off ? Math.round(room_cents * p.percent_off / 100) : Math.min(p.amount_off_cents ?? 0, room_cents);

export const freeUntil = (policy: Policy, checkin: string) => addDays(checkin, -POLICIES[policy].days);

// What a guest gets back if they cancel on `today`.
export function refundFor(b: { policy: Policy; checkin: string; total_cents: number; nights: number }, today: string) {
  if (today >= b.checkin) return { allowed: false, refund_cents: 0, free: false };
  if (today < freeUntil(b.policy, b.checkin)) return { allowed: true, refund_cents: b.total_cents, free: true };
  if (b.policy === 'strict') return { allowed: true, refund_cents: 0, free: false };
  return { allowed: true, refund_cents: b.total_cents - Math.round(b.total_cents / b.nights), free: false };
}

export const ratingWord = (r: number) => (r >= 4.7 ? 'Exceptional' : r >= 4.4 ? 'Wonderful' : r >= 4 ? 'Very good' : r >= 3.5 ? 'Good' : 'Fair');
