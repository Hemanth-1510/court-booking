# Sports Facility Court Booking Platform

Full-stack booking system for badminton courts with multi-resource booking (court + optional equipment + optional coach), dynamic pricing, and basic waitlisting.

## Tech Stack
- Backend: Node.js, Express, Prisma ORM, SQLite (swap-ready to Postgres), date-fns.
- Frontend: React (Vite), vanilla CSS.

## Setup
1) Backend
```
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name init
node prisma/seed.js
npm run dev   # starts on 4000
```

2) Frontend
```
cd frontend
npm install
npm run dev   # starts on 5173
```

By default the frontend expects the API at `http://localhost:4000/api` (configurable via `VITE_API_BASE`).

## API (high level)
- `GET /health`
- `GET /api/courts`, `/api/equipment`, `/api/coaches`, `/api/pricing-rules`
- `GET /api/bookings`
- `POST /api/price/quote` → live price breakdown
- `POST /api/bookings` → atomic booking (court + coach + equipment); `waitlistIfFull` to auto waitlist
- Admin: `POST/PATCH /api/admin/courts|equipment|coaches|pricing-rules`

## Design Write-up (≈350 words)
The data model centers on `Booking`, which links a user to a `Court`, optional `Coach`, and equipment items. Time is stored as `startTime`/`endTime` with `durationMinutes` for quick pricing math. `Court` tracks `type` (INDOOR/OUTDOOR), a per-hour `baseRate`, and activity flags. `Equipment` keeps `totalQuantity` so we can aggregate usage per overlapping slot. `Coach` has `hourlyRate` and `CoachAvailability` entries (weekday + minute ranges) for future finer-grain checks. `PricingRule` is a generic rule table with `scope` (weekday, time range, court type, or custom), `type` (surcharge vs multiplier), JSON `config`, and `priority`; this avoids hardcoding peak/weekend/indoor logic. `WaitlistEntry` captures intent when a slot is full, referencing preferred court/type and desired time.

Availability: `ensureAvailability` runs inside a Prisma transaction. It checks overlapping bookings for the selected court and, if provided, the coach. Equipment availability is computed by summing `BookingEquipment.quantity` for overlapping confirmed bookings and ensuring it stays under `Equipment.totalQuantity`. If any check fails, the transaction aborts and the API can optionally place the user on the waitlist. This keeps booking atomic—either all resources are reserved or none are.

Pricing: `calculatePrice` first computes base charges: court hourly rate × hours, coach hourly rate × hours (if chosen), and equipment rental sums. It then applies active `PricingRule`s in priority order. `SURCHARGE` rules add/subtract fixed amounts; `MULTIPLIER` rules scale the running total. Rule matching considers weekday, hour window, court type, and optional custom constraints. The function returns both total and a breakdown (base components, pre-rule subtotal, per-rule deltas) for clear UX and auditability. All prices are stored in cents to avoid floating errors.

API layering: Express routes stay thin and delegate to services. Public routes expose catalog data, pricing quotes, booking creation, and booking history. Admin routes support CRUD/toggling for courts, equipment, coaches, and pricing rules so pricing is configuration-driven. Prisma transactions guarantee atomicity, and SQLite keeps local setup simple; swapping to Postgres only changes the datasource.

Frontend: A simple React UI lists recent bookings and a booking form where users pick court, coach, equipment, start time, and duration. A “Get price” action calls the quote endpoint for live totals. Submissions hit the booking API with optional auto-waitlist. Styling is minimal CSS for clarity; state uses React hooks, and API base URL is configurable. This frontend is intentionally lightweight to demonstrate flow; it can be extended with calendars, slot views, and admin dashboards.

