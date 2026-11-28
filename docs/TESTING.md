# Testing guide

## 1. Automated backend tests (no AWS needed)
```bash
cd backend
npm test
```
15 tests cover: refund tiers and amounts, date/phone/email validation, Cognito group parsing, package listing, booking creation (server-side total, seat holding, overbooking), ownership (another user gets 404 on read/pay/cancel), payment success/failure/double-pay, all four cancellation tiers with refund records and seat restoration, admin approve/reject refund, admin authorization (customer, wrong group, group without Admins row → 403), admin confirm/cancel, package CRUD + image validation, reviews, profile and reminders.

They run against an in-memory DynamoDB stand-in (`test/fakeDb.js`) that understands the expression shapes used in the code. They prove the business logic; the real DynamoDB/IAM/API Gateway behaviour is verified by the end-to-end checks below.

## 2. Infrastructure checks
```bash
cd infra && terraform fmt && terraform validate && terraform plan
```

## 3. End-to-end checklist (after deployment)
Use a private browser window for the customer and a normal window for the admin.

**Public site**
- [ ] Home loads with hero text "Explore the World. Create Memories.", 6 destination cards, featured packages from the API.
- [ ] Destination card → Packages filtered by that destination; search box + filters + sort work.
- [ ] Package details show images, itinerary, hotel, transport, inclusions/exclusions, cancellation policy, seats, Book Now.
- [ ] Mobile width (≈375 px): hamburger menu works, cards stack.

**Registration & login**
- [ ] Register → verification code email arrives (Cognito) → enter code → "Email verified".
- [ ] Wrong password shows "Incorrect email or password".
- [ ] Login → lands on Dashboard. Logout works. Visiting `/dashboard` logged-out redirects to login.
- [ ] Forgot password: code email → new password → login with it.
- [ ] After registering, a "Welcome to Tripora" email arrives from your SMTP sender (no confirmation click needed).

**Booking & payment**
- [ ] Book Now (2 adults on a ₹10,999 package) → total shows ₹21,998 → Continue to payment.
- [ ] Payment page shows the TEST banner, booking ID, package, date, travellers, total; all 5 methods selectable; QR shows "TEST ONLY".
- [ ] "Simulate failed payment" → stays *Pending Payment*; "Pay (test)" → *Confirmed*, receipt downloads, confirmation email arrives.
- [ ] Dashboard counts (Total / Upcoming / Completed / Cancelled) and My Bookings table are right; Download Receipt works.
- [ ] Package seats dropped by the booked amount (visible on the package page).

**Cancellation & refunds**
- [ ] Cancel a booking whose travel date is ≥10 days away → preview 80 %, amounts correct → confirm → status *Refund Processing*, seats restored.
- [ ] Repeat with travel dates 6, 3 and 1 days away → 50 %, 10 %, 0 % (0 % goes straight to *Cancelled*).
- [ ] Cancel an unpaid booking → no refund.

**Admin portal (`/admin/login`)**
- [ ] A customer account cannot sign in there; the admin can.
- [ ] Overview numbers match reality (users, packages, bookings, revenue, pending payments, cancelled, pending refunds).
- [ ] Packages: add (with image upload + itinerary), edit price/seats, disable (disappears from public site), enable, delete.
- [ ] Bookings: search by ID, filter by destination/status/date; Confirm a pending booking with a reference; Cancel.
- [ ] Users: search; booking history opens. Payments: search by Payment ID, filter by status.
- [ ] Refunds: Approve (booking → *Refunded*, payment shows refunded amount, customer emailed) and Reject with a reason (booking → *Cancelled*).
- [ ] Reports: monthly revenue bars, popular packages, cancellations, payment statistics.
- [ ] "Send travel reminders" reports how many were sent (bookings starting within 2 days).

**Security spot checks** (see API_TESTS.md): no token → 401; customer token on `/admin/*` → 401; another customer's booking → 404; tampered amount in payment/booking requests is ignored.

## 4. Load/cost notes
All services are pay-per-use; with no traffic the cost is close to zero (CloudFront/S3/Lambda/DynamoDB on-demand/API Gateway). Cognito is free for the first 10 000 monthly active users.
