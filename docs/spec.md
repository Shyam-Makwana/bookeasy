# BookEasy spec

BookEasy is a hotel booking site. Guests search stays by city and dates, book rooms, and manage their trips. Hotel owners list their hotels and run their reservations. An admin reviews new listings and keeps the site clean.

## What the old project did

The original BookEasy (React, Express, MySQL, Stripe, Firebase) had:

- Sign up and sign in with email and password, plus Google, Facebook and phone sign in through Firebase
- Forgot password by email link (30 minute token)
- Search hotels by city, check in, check out, rooms and guests, with rooms left for those dates
- Hotel page with photos, description, beds, guests per room, bathrooms, wifi, TV and a price calculator
- Booking with guest details and billing address, a price breakdown (rooms, service fee, tax) and Stripe test checkout
- Guest dashboard: hotels stayed, rooms booked, total spent, monthly spending chart, current and past bookings with payment details
- Profile update
- Hotel owner: register a hotel with photo upload
- Newsletter subscribe with a welcome email
- A third party chat widget

## What this version keeps and adds

| Old feature | Now |
| --- | --- |
| Email and password sign in | Kept, with lockout after 5 wrong tries |
| Google, Facebook, phone sign in | Replaced by "email me a sign in code" (no third party account needed) |
| Forgot password | Kept, 1 hour link by email |
| Search with rooms left | Kept, with real per night availability, price filter, amenity filter and sort |
| Hotel page and calculator | Kept, with photos, amenities, house times, reviews and a live quote |
| Booking with billing and price breakdown | Kept. Demo payment, no card is entered or charged |
| Guest dashboard and chart | Kept |
| Current and past bookings | Kept as Trips: upcoming, past, cancelled |
| Profile update | Kept, plus password change and email preferences |
| Owner hotel registration with photos | Kept, plus edit, photo order, pause, and admin approval |
| Newsletter | Kept, with a welcome email |
| Chat widget | Replaced by messages between guest and hotel on each booking |

New, because a real booking product needs them:

- Cancel a trip. Free until the day before check in, after that the first night is kept. Refund shown before you confirm.
- Change dates, rooms or guests on a trip, with a new quote and the difference charged or refunded.
- Email confirmations for booking, change and cancel. A reminder 2 days before check in. A review request after check out.
- Reviews (1 to 5 stars) after a stay, shown on the hotel page and in search.
- Saved stays.
- In app notifications with an unread count.
- Owner side: overview with revenue, occupancy for the next 14 days and today's arrivals; reservations list; check a guest in; cancel with a reason (guest gets a full refund).
- Admin side: listing review queue (approve or reject with a reason), pause a listing, all bookings, users (suspend or restore), audit log.
- Try as a demo guest, owner or admin with one click. Demo data resets every night.

## Roles

- Guest: searches, books, manages trips, reviews, messages hotels.
- Owner: everything a visitor can see, plus their listings and reservations.
- Admin: listings review, bookings, users, audit log.

## Rules

- Availability is counted per night: each hotel has a number of identical rooms, and a night is full when booked rooms reach that number. The check runs inside the same database batch as the booking so two people cannot take the last room.
- Stays are 1 to 30 nights, up to 180 days ahead.
- Price: rooms x nights x nightly rate, plus a 6% service fee and 9% tax.
- New listings start as "waiting for review" and go live after an admin approves them.
- Demo users never get email; any code shows on screen.
- Sessions last 7 days, sign in codes 10 minutes.

## Stack

Cloudflare Workers with static assets, Hono API under `/api`, D1 database, React 19 with react-router, zod for validation, Brevo for email, and a maintenance job run by API traffic at most every 30 minutes (cleanup, finished stays, reminders, and a demo reset once a day after 10:00 UTC). It moves to a cron trigger if a free slot opens up.
