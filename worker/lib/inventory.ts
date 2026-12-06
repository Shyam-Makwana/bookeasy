import { addDays, nightsBetween, todayISO, LIMITS } from '../../shared/schema';
import { ApiError } from './http';

export const nightsOf = (checkin: string, checkout: string) => {
  const out: string[] = [];
  for (let d = checkin; d < checkout; d = addDays(d, 1)) out.push(d);
  return out;
};

export function checkDates(checkin: string, checkout: string) {
  const n = nightsBetween(checkin, checkout);
  if (Number.isNaN(n) || n < 1) throw new ApiError(422, 'VALIDATION', 'Check out must be after check in.', { checkout: 'Check out must be after check in' });
  if (n > LIMITS.maxNights) throw new ApiError(422, 'VALIDATION', `Stays can be up to ${LIMITS.maxNights} nights.`, { checkout: `Stays can be up to ${LIMITS.maxNights} nights` });
  if (checkin < todayISO()) throw new ApiError(422, 'VALIDATION', 'Check in cannot be in the past.', { checkin: 'Check in cannot be in the past' });
  if (checkin > todayISO(LIMITS.maxDaysAhead)) throw new ApiError(422, 'VALIDATION', `You can book up to ${LIMITS.maxDaysAhead} days ahead.`, { checkin: `You can book up to ${LIMITS.maxDaysAhead} days ahead` });
  return n;
}

// Fewest free rooms across the nights, per room type.
export async function roomsLeft(db: D1Database, types: { id: string; count: number }[], checkin: string, checkout: string) {
  const left = new Map(types.map((t) => [t.id, t.count]));
  if (!types.length) return left;
  const ph = types.map(() => '?').join(',');
  const { results } = await db.prepare(`SELECT room_type_id AS id, MAX(booked) AS peak FROM room_nights WHERE room_type_id IN (${ph}) AND night >= ? AND night < ? GROUP BY room_type_id`)
    .bind(...types.map((t) => t.id), checkin, checkout).all<{ id: string; peak: number }>();
  for (const r of results) left.set(r.id, Math.max(0, (left.get(r.id) ?? 0) - r.peak));
  return left;
}

// Statements that take or give back rooms. Run in one batch: the CHECK on room_nights rejects overbooking.
export function holdRooms(db: D1Database, typeId: string, capacity: number, checkin: string, checkout: string, rooms: number) {
  return nightsOf(checkin, checkout).map((night) =>
    db.prepare('INSERT INTO room_nights (room_type_id, night, booked, capacity) VALUES (?, ?, ?, ?) ON CONFLICT(room_type_id, night) DO UPDATE SET booked = booked + excluded.booked')
      .bind(typeId, night, rooms, capacity));
}
export function releaseRooms(db: D1Database, typeId: string, checkin: string, checkout: string, rooms: number) {
  return [db.prepare('UPDATE room_nights SET booked = MAX(0, booked - ?) WHERE room_type_id = ? AND night >= ? AND night < ?').bind(rooms, typeId, checkin, checkout)];
}

export const isSoldOut = (e: unknown) => String((e as Error)?.message ?? e).includes('CHECK constraint failed');
export const soldOut = () => new ApiError(409, 'SOLD_OUT', 'Those rooms were just taken for some of your nights. Try other dates or fewer rooms.');
