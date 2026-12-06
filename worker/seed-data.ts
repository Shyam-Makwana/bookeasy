import type { Amenity, Kind, Policy } from '../shared/schema';

export const DEMO = {
  guest: { id: 'demo-guest', email: 'guest@bookeasy.test', first: 'Maya', last: 'Patel', role: 'guest', city: 'Bloomington, IN' },
  owner: { id: 'demo-owner', email: 'owner@bookeasy.test', first: 'Daniel', last: 'Brooks', role: 'owner', city: 'Bloomington, IN' },
  admin: { id: 'demo-admin', email: 'admin@bookeasy.test', first: 'Riya', last: 'Shah', role: 'admin', city: 'Indianapolis, IN' },
} as const;

export const OWNERS = [
  { id: 'demo-owner-elena', email: 'elena@bookeasy.test', first: 'Elena', last: 'Ruiz' },
  { id: 'demo-owner-marcus', email: 'marcus@bookeasy.test', first: 'Marcus', last: 'Lee' },
  { id: 'demo-owner-grace', email: 'grace@bookeasy.test', first: 'Grace', last: 'Kim' },
];

export const GUESTS = [
  ['Jordan', 'Hayes', 'Columbus, OH'], ['Priya', 'Nair', 'Chicago, IL'], ['Sam', 'Ortega', 'Denver, CO'], ['Lena', 'Fischer', 'Madison, WI'],
  ['Omar', 'Haddad', 'Detroit, MI'], ['Chloe', 'Bennett', 'Louisville, KY'], ['Ken', 'Watanabe', 'Portland, OR'], ['Aisha', 'Bello', 'Atlanta, GA'],
  ['Tom', 'Novak', 'Cleveland, OH'], ['Rosa', 'Delgado', 'Phoenix, AZ'], ['Ethan', 'Clarke', 'St. Louis, MO'], ['Mei', 'Lin', 'Minneapolis, MN'],
].map(([first, last, city], i) => ({ id: `demo-g${i + 1}`, email: `${first.toLowerCase()}.${last.toLowerCase()}@bookeasy.test`, first, last, city }));

type Room = [name: string, price: number, count: number, guests: number, beds: number, bed: string, sqft: number, breakfast: boolean, description: string];
export type SeedHotel = {
  id: string; owner: string; name: string; kind: Kind; stars: number; city: string; state: string; zip: string; address: string; hood: string;
  phone: string; policy: Policy; weekend: number; look: number; status: 'live' | 'pending'; amenities: Amenity[]; description: string; rooms: Room[];
};

const std = (price: number, count: number): Room[] => [
  ['Queen room', price, count, 2, 1, 'Queen', 260, false, 'A quiet room with one queen bed, a desk and a rain shower.'],
  ['Double queen', Math.round(price * 1.25), Math.ceil(count * 0.7), 4, 2, 'Queen', 340, false, 'Two queen beds, good for families or friends sharing.'],
];

export const HOTELS: SeedHotel[] = [
  { id: 'h-sample-gates', owner: DEMO.owner.id, name: 'Sample Gates Inn', kind: 'inn', stars: 3, city: 'Bloomington', state: 'IN', zip: '47408', address: '214 E Kirkwood Ave', hood: 'Downtown',
    phone: '8125550142', policy: 'flexible', weekend: 15, look: 0, status: 'live', amenities: ['wifi', 'breakfast', 'parking', 'ac', 'workspace', 'tv'],
    description: 'A small inn two blocks from the campus gates, with fresh coffee all day, a porch for slow mornings and easy walks to Kirkwood restaurants. Quiet rooms, friendly front desk, free parking out back.',
    rooms: [...std(119, 8), ['Garden suite', 219, 2, 4, 1, 'King', 520, true, 'A king bed, a sofa bed and doors onto the back garden. Breakfast for two included.']] },
  { id: 'h-monroe-lake', owner: DEMO.owner.id, name: 'Monroe Lake Lodge', kind: 'resort', stars: 4, city: 'Bloomington', state: 'IN', zip: '47401', address: '4850 S State Rd 446', hood: 'Lake Monroe',
    phone: '8125550188', policy: 'moderate', weekend: 20, look: 3, status: 'live', amenities: ['wifi', 'pool', 'parking', 'restaurant', 'bar', 'pets', 'ac', 'spa', 'breakfast'],
    description: 'A wooded lodge on the shore of Lake Monroe with a heated pool, kayak rentals and a lakeside restaurant. Twenty minutes from downtown Bloomington and a world away from it.',
    rooms: [['Lakeview king', 189, 10, 2, 1, 'King', 380, false, 'One king bed and a balcony over the water.'], ['Family cabin', 279, 4, 6, 3, 'Queen', 760, true, 'A private cabin with two queens, a sofa bed, a kitchenette and breakfast for the family.']] },
  { id: 'h-kirkwood-suites', owner: DEMO.owner.id, name: 'Kirkwood Suites', kind: 'apartment', stars: 3, city: 'Bloomington', state: 'IN', zip: '47404', address: '401 W Kirkwood Ave', hood: 'Kirkwood',
    phone: '8125550119', policy: 'flexible', weekend: 10, look: 6, status: 'pending', amenities: ['wifi', 'kitchen', 'laundry', 'workspace', 'ac'],
    description: 'Studio apartments with full kitchens above a bakery on Kirkwood Avenue. Made for longer stays, visiting parents and anyone who wants to cook.',
    rooms: [['Studio', 99, 6, 2, 1, 'Queen', 420, false, 'A queen bed, a full kitchen and a washer and dryer.']] },
  { id: 'h-mass-ave', owner: DEMO.owner.id, name: 'The Mass Ave Hotel', kind: 'boutique', stars: 4, city: 'Indianapolis', state: 'IN', zip: '46204', address: '640 Massachusetts Ave', hood: 'Mass Ave',
    phone: '3175550163', policy: 'moderate', weekend: 10, look: 1, status: 'live', amenities: ['wifi', 'bar', 'restaurant', 'gym', 'ac', 'workspace', 'tv', 'ev'],
    description: 'A converted 1920s printing works on the busiest stretch of Mass Ave, with a rooftop bar, theater tickets at the desk and a short walk to Monument Circle.',
    rooms: [['King room', 169, 12, 2, 1, 'King', 300, false, 'A king bed, brick walls and big factory windows.'], ['Corner suite', 259, 3, 4, 1, 'King', 610, true, 'A corner suite with a sofa bed, two views and breakfast included.']] },
  { id: 'h-canal-walk', owner: 'demo-owner-elena', name: 'Canal Walk Hotel', kind: 'hotel', stars: 3, city: 'Indianapolis', state: 'IN', zip: '46202', address: '350 W New York St', hood: 'Downtown',
    phone: '3175550127', policy: 'flexible', weekend: 0, look: 4, status: 'live', amenities: ['wifi', 'parking', 'pool', 'gym', 'breakfast', 'ac', 'tv', 'accessible'],
    description: 'A practical downtown hotel on the canal, steps from the museums and the convention center. Free breakfast, an indoor pool and covered parking.',
    rooms: std(129, 20) },
  { id: 'h-lakeshore', owner: 'demo-owner-marcus', name: 'Lakeshore Grand', kind: 'hotel', stars: 5, city: 'Chicago', state: 'IL', zip: '60611', address: '505 N Lake Shore Dr', hood: 'Streeterville',
    phone: '3125550190', policy: 'strict', weekend: 0, look: 2, status: 'live', amenities: ['wifi', 'spa', 'gym', 'pool', 'restaurant', 'bar', 'ac', 'workspace', 'accessible', 'tv'],
    description: 'A tall, calm hotel on the lake with floor to ceiling windows, a full spa and a pool on the 40th floor. Navy Pier and the Magnificent Mile are a short walk away.',
    rooms: [['Deluxe king', 329, 30, 2, 1, 'King', 420, false, 'A king bed and a wall of glass looking over the lake.'], ['Two queen city view', 359, 20, 4, 2, 'Queen', 480, false, 'Two queens and a view down the Chicago River.'], ['Lake suite', 649, 6, 4, 1, 'King', 980, true, 'A separate living room, a soaking tub and breakfast for two.']] },
  { id: 'h-wicker-lofts', owner: 'demo-owner-elena', name: 'Wicker Park Lofts', kind: 'apartment', stars: 3, city: 'Chicago', state: 'IL', zip: '60622', address: '1550 N Milwaukee Ave', hood: 'Wicker Park',
    phone: '3125550133', policy: 'flexible', weekend: 10, look: 5, status: 'live', amenities: ['wifi', 'kitchen', 'laundry', 'workspace', 'ac', 'pets'],
    description: 'Loft apartments above Milwaukee Avenue with exposed beams, full kitchens and the Blue Line at the corner. Cafes, record shops and bars right downstairs.',
    rooms: [['One bedroom loft', 159, 8, 3, 1, 'Queen', 650, false, 'A queen bedroom, a sofa bed and a full kitchen.'], ['Two bedroom loft', 239, 4, 6, 2, 'Queen', 980, false, 'Two queen bedrooms and space for six.']] },
  { id: 'h-beacon-hill', owner: 'demo-owner-grace', name: 'Beacon Hill House', kind: 'boutique', stars: 4, city: 'Boston', state: 'MA', zip: '02114', address: '25 Charles St', hood: 'Beacon Hill',
    phone: '6175550151', policy: 'moderate', weekend: 15, look: 7, status: 'live', amenities: ['wifi', 'breakfast', 'ac', 'workspace', 'tv'],
    description: 'A brick townhouse on Charles Street with fourteen rooms, a library and breakfast by the fire. The Common, the Public Garden and the river are all within ten minutes on foot.',
    rooms: [['Classic queen', 239, 8, 2, 1, 'Queen', 240, true, 'A cozy queen room with breakfast included.'], ['Townhouse king', 319, 6, 2, 1, 'King', 360, true, 'A king bed, a fireplace and breakfast included.']] },
  { id: 'h-harbor-point', owner: 'demo-owner-marcus', name: 'Harbor Point Hotel', kind: 'hotel', stars: 4, city: 'Boston', state: 'MA', zip: '02210', address: '70 Seaport Blvd', hood: 'Seaport',
    phone: '6175550176', policy: 'strict', weekend: 0, look: 2, status: 'live', amenities: ['wifi', 'gym', 'restaurant', 'bar', 'ac', 'accessible', 'shuttle', 'tv'],
    description: 'A modern hotel on the Seaport waterfront with harbor views, a seafood restaurant and a free shuttle to Logan Airport.',
    rooms: std(269, 24) },
  { id: 'h-west-village', owner: 'demo-owner-grace', name: 'West Village Inn', kind: 'inn', stars: 3, city: 'New York', state: 'NY', zip: '10014', address: '112 Bank St', hood: 'West Village',
    phone: '2125550128', policy: 'moderate', weekend: 20, look: 0, status: 'live', amenities: ['wifi', 'breakfast', 'ac', 'tv'],
    description: 'Twelve rooms in an 1840s row house on a tree lined block, with a garden out back. The Hudson River park and the High Line start around the corner.',
    rooms: [['Cozy double', 229, 6, 2, 1, 'Double', 180, true, 'A small, bright room with a double bed and breakfast included.'], ['Garden queen', 299, 4, 2, 1, 'Queen', 260, true, 'A queen bed and a door to the garden.']] },
  { id: 'h-midtown-tower', owner: 'demo-owner-marcus', name: 'Midtown Tower', kind: 'hotel', stars: 4, city: 'New York', state: 'NY', zip: '10036', address: '147 W 43rd St', hood: 'Times Square',
    phone: '2125550199', policy: 'strict', weekend: 25, look: 1, status: 'live', amenities: ['wifi', 'gym', 'bar', 'restaurant', 'ac', 'accessible', 'workspace', 'tv'],
    description: 'A 36 floor tower one block from Times Square and the theaters. Fast elevators, quiet rooms above the noise and a late night lobby bar.',
    rooms: [['City king', 279, 40, 2, 1, 'King', 300, false, 'A king bed high above 43rd Street.'], ['Two queen', 319, 30, 4, 2, 'Queen', 360, false, 'Two queen beds and a skyline view.']] },
  { id: 'h-mission-street', owner: 'demo-owner-elena', name: 'Mission Street Stay', kind: 'boutique', stars: 3, city: 'San Francisco', state: 'CA', zip: '94110', address: '2290 Mission St', hood: 'Mission District',
    phone: '4155550144', policy: 'flexible', weekend: 15, look: 6, status: 'live', amenities: ['wifi', 'ac', 'workspace', 'bar', 'tv'],
    description: 'A colorful boutique hotel in the Mission with murals in every hallway, taquerias on the block and BART two minutes away. Dolores Park is a short walk uphill.',
    rooms: std(189, 10) },
  { id: 'h-nob-hill', owner: 'demo-owner-grace', name: 'Nob Hill Residence', kind: 'hotel', stars: 4, city: 'San Francisco', state: 'CA', zip: '94108', address: '950 Mason St', hood: 'Nob Hill',
    phone: '4155550181', policy: 'moderate', weekend: 10, look: 3, status: 'live', amenities: ['wifi', 'gym', 'restaurant', 'spa', 'ac', 'workspace', 'tv', 'accessible'],
    description: 'A classic hotel at the top of Nob Hill, where the cable cars cross. Bay views from the upper floors and a quiet spa downstairs.',
    rooms: [['Superior king', 299, 16, 2, 1, 'King', 340, false, 'A king bed and a city view.'], ['Bay view suite', 499, 4, 4, 1, 'King', 720, true, 'A suite with a sofa bed, a bay view and breakfast included.']] },
  { id: 'h-south-congress', owner: 'demo-owner-elena', name: 'South Congress Motor Court', kind: 'inn', stars: 3, city: 'Austin', state: 'TX', zip: '78704', address: '1603 S Congress Ave', hood: 'South Congress',
    phone: '5125550136', policy: 'flexible', weekend: 25, look: 4, status: 'live', amenities: ['wifi', 'pool', 'parking', 'pets', 'ac', 'bar', 'tv'],
    description: 'A restored 1950s motor court on South Congress with a palm lined pool, a taco truck in the lot and live music most nights within a few blocks.',
    rooms: [['King room', 179, 10, 2, 1, 'King', 280, false, 'A king bed and a door onto the pool deck.'], ['Bunk room', 199, 4, 4, 2, 'Twin', 320, false, 'Two sets of bunks for friends on a budget.']] },
  { id: 'h-lady-bird', owner: 'demo-owner-marcus', name: 'Lady Bird Lake Hotel', kind: 'hotel', stars: 4, city: 'Austin', state: 'TX', zip: '78701', address: '111 E Cesar Chavez St', hood: 'Downtown',
    phone: '5125550172', policy: 'moderate', weekend: 15, look: 2, status: 'live', amenities: ['wifi', 'pool', 'gym', 'restaurant', 'bar', 'ac', 'ev', 'accessible', 'tv'],
    description: 'A downtown hotel on the trail around Lady Bird Lake, with a rooftop pool, bikes to borrow and Sixth Street a few minutes away.',
    rooms: std(219, 26) },
  { id: 'h-pike-place', owner: 'demo-owner-grace', name: 'Pike Place Lodge', kind: 'boutique', stars: 4, city: 'Seattle', state: 'WA', zip: '98101', address: '1900 1st Ave', hood: 'Pike Place',
    phone: '2065550158', policy: 'moderate', weekend: 15, look: 7, status: 'live', amenities: ['wifi', 'restaurant', 'bar', 'ac', 'workspace', 'pets', 'tv'],
    description: 'A timber lodge above the market with Puget Sound views, a wood stove in the lobby and the ferries a short walk downhill.',
    rooms: [['Market queen', 229, 10, 2, 1, 'Queen', 270, false, 'A queen bed over the market lights.'], ['Sound view king', 289, 8, 2, 1, 'King', 330, false, 'A king bed and a view over the water to the mountains.']] },
  { id: 'h-capitol-hill', owner: 'demo-owner-elena', name: 'Capitol Hill Guesthouse', kind: 'inn', stars: 3, city: 'Seattle', state: 'WA', zip: '98102', address: '1212 E Pine St', hood: 'Capitol Hill',
    phone: '2065550124', policy: 'flexible', weekend: 10, look: 5, status: 'live', amenities: ['wifi', 'breakfast', 'workspace', 'laundry'],
    description: 'A craftsman house turned guesthouse in the middle of Capitol Hill, with homemade breakfast, a reading room and light rail to downtown.',
    rooms: [['Queen room', 149, 6, 2, 1, 'Queen', 220, true, 'A queen bed and breakfast included.']] },
  { id: 'h-fremont-bridge', owner: 'demo-owner-grace', name: 'Fremont Bridge Inn', kind: 'inn', stars: 3, city: 'Seattle', state: 'WA', zip: '98103', address: '3410 Fremont Ave N', hood: 'Fremont',
    phone: '2065550117', policy: 'moderate', weekend: 10, look: 0, status: 'pending', amenities: ['wifi', 'parking', 'pets'],
    description: 'A small inn next to the Fremont Bridge and the canal path, close to the Sunday market.',
    rooms: [['Canal queen', 169, 5, 2, 1, 'Queen', 250, false, 'A queen bed by the canal.']] },
];

export const REVIEWS: [number, string, string][] = [
  [5, 'Would stay again', 'Spotless room, quiet at night and the front desk sorted out a late check in without any fuss.'],
  [5, 'Perfect location', 'We walked everywhere. The bed was great and the coffee in the lobby saved our mornings.'],
  [4, 'Very comfortable', 'Room was bigger than the photos suggested. Only wish the wifi had been a little faster.'],
  [5, 'Lovely staff', 'They remembered our names by day two and had restaurant ideas for every night.'],
  [4, 'Good value', 'Clean, friendly and fair for the price. Parking was easy and breakfast had real choices.'],
  [3, 'Fine for a night', 'The room was clean but street noise kept us up until midnight. Ask for a room at the back.'],
  [5, 'Our new favorite', 'Second time here and it was even better. The view from the room is worth it alone.'],
  [4, 'Great for work trips', 'Good desk, strong shower, quick check out. Everything I need on a short trip.'],
  [5, 'Beautiful place', 'The building is full of character and the rooms are calm and well thought out.'],
  [4, 'Nice stay with kids', 'Plenty of space for four and the pool kept the kids happy every afternoon.'],
  [3, 'Mixed', 'Lovely common areas, but our room needed some updates. Staff were kind about it.'],
  [5, 'Easy and relaxing', 'Booking, check in, check out, all smooth. Exactly what a weekend away should be.'],
];
