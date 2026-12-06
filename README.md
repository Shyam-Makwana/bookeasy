# BookEasy

Live at [bookeasy.shyammakwana.com](https://bookeasy.shyammakwana.com)

BookEasy is a hotel booking site. Travelers search stays by city and dates, compare rooms with the full price up front, book, change or cancel, message the hotel and leave a review. Hotel owners list their properties, check guests in and reply to reviews. Admins approve new listings and look after the whole marketplace.

It started as my master's project. Payments are a demo, so no card is charged.

## Try it

Open the site and pick a role under "Try it as someone else". No sign up needed, and the demo data resets every night.

* Maya Patel, a traveler: a Chicago trip in two days, a past stay to review, a few saved hotels
* Daniel Brooks, a hotel owner: guests arriving today, a listing waiting for review, messages to answer
* Riya Shah, an admin: approve or send back listings, suspend users, run promo codes, read the activity log

Demo accounts do not get email, so codes are shown on screen. Try the code WELCOME10 at checkout.

## What travelers get

* Search by city and dates, then filter by price, stars, guest rating, breakfast, free cancellation and amenities
* Real availability: rooms are counted night by night, so a sold out room cannot be booked twice
* Weekend pricing, a 6% service fee and taxes, all shown before you book
* Change dates or rooms and pay or get back only the difference
* Cancel from your trip page with the refund worked out from the hotel's policy
* A message thread with the hotel on every booking, plus reminders and receipts
* Saved stays, recently viewed stays and a small travel dashboard

## Cancellation rules

Each hotel picks one policy.

* Flexible: free until 1 day before check in, then the first night is kept
* Moderate: free until 5 days before, then the first night is kept
* Strict: free until 14 days before, then no refund

If a hotel cancels, the guest always gets everything back.

## For hotels and admins

* Owners add a property, room types with prices and counts, and up to 6 photos
* New listings go to an admin for review before guests can see them
* Owners see today's arrivals and departures, a 14 night occupancy grid and earnings by month
* Admins approve, send back or pause listings, suspend users, hide reviews, create promo codes and see every change in an activity log

## Keeping accounts safe

* Sign in with a password or a 6 digit code from your email
* New accounts confirm their email with a code
* Sign in pauses for 15 minutes after 5 wrong passwords
* Sign in, sign up and code requests are rate limited

## What is inside

* React and Vite for the app
* Cloudflare Workers with Hono for the API
* Cloudflare D1 for the database and photos
* Brevo for emails

## Run it locally

You need Node 24.

```
npm install
npm run db:migrate
npm run dev
```

Put `DEV_SHOW_CODES=1` in a `.dev.vars` file to see sign in codes on screen instead of by email.

## Deploy

```
npm run db:migrate:remote
npm run deploy
```

Set the Brevo key once with `npx wrangler secret put BREVO_API_KEY`.
