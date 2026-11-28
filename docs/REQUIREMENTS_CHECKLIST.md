# Requirements checklist – your prompt, section by section

✅ = implemented as written · ⚠️ = implemented with a note (nothing silently dropped)

| § | Requirement | Status | Where |
|---|---|---|---|
| 1 | React + Vite + Tailwind, responsive, reusable components | ✅ | `frontend/` |
| 1 | Only S3, CloudFront, Route 53, Cognito, API Gateway, Lambda, DynamoDB, SSM Parameter Store (SMTP password); no EC2/RDS/ECS/EKS/Docker | ✅ ⚠️ | `infra/`. Note: Lambda logging uses CloudWatch Logs (built in), custom domains need an ACM certificate, and the optional daily reminder schedule uses EventBridge (off by default). |
| 2 | Premium design, hero, navbar + logo, Home/Packages/About Us/Contact, Login/Register, search & filter, package cards, mobile nav, footer with contact/links/social icons, animations | ✅ | `components/Layout.jsx`, `pages/Home.jsx`, `pages/Packages.jsx`, `index.css` |
| 3 | Hero text, subheading, two buttons, search (destination, date, travellers, search) | ✅ | `pages/Home.jsx` |
| 3 | Popular destinations: Goa, Manali, Kashmir, Kerala, Rajasthan, Bali | ✅ | `data/content.js` |
| 3 | Featured packages (image, name, destination, duration, price pp, rating, View Details, Book Now) | ✅ | `components/PackageCard.jsx` |
| 3 | Why Choose Us (5 items) | ✅ | `data/content.js` |
| 3 | Testimonials | ⚠️ | Home shows 3 sample testimonials; real reviews appear on each package page. |
| 3 | Footer: About, Quick Links, Contact, Social, Privacy Policy, Terms | ✅ | `Layout.jsx`, `pages/Static.jsx` |
| 4 | Cognito: register (name, email, mobile, password, confirm), email verification, login, logout, forgot/reset password, redirect to dashboard, tokens protect API + private routes | ✅ | `pages/AuthPages.jsx`, `lib/auth.js`, `infra/cognito.tf`, API authorizers |
| 5 | Package listing with the 6 sample packages and all required fields (ID, name, destination, description, images, price, duration, seats, inclusions, exclusions, itinerary, rating, status) from DynamoDB via API Gateway + Lambda | ✅ | `data/packages.json`, `handlers/packages.js` |
| 6 | Details page: images, description, destination, duration, price, day-wise itinerary, hotel, transport, inclusions, exclusions, cancellation policy, seats, Book Now | ✅ | `pages/PackageDetails.jsx` |
| 7 | Booking form (all 10 fields), dynamic total, unique Booking ID, DynamoDB record, 5 statuses, users cannot create/view others' bookings | ✅ | `pages/Booking.jsx`, `handlers/bookings.js` |
| 8 | Payment page (ID, package, date, travellers, total), UPI/QR/Debit/Credit/Net Banking, no card data stored, simulation mode clearly marked, confirm only after validated success, Payments table | ✅ ⚠️ | `pages/Payment.jsx`, `handlers/payments.js`, `lib/paymentProvider.js`. No real gateway is wired (no credentials were provided) – test mode only, as the prompt specifies for that case. |
| 9 | Dashboard: welcome, profile, 4 counters, My Bookings table with View/Receipt/Cancel, profile view/update | ✅ | `pages/Dashboard.jsx`, `BookingDetails.jsx`, `lib/receipt.js` |
| 10 | Cancellation policy computed in Lambda; shows amount, date, %, refund, fee; request stored; refunds never auto-completed | ⚠️ | `lib/policy.js`, `lib/cancellation.js`. The prompt does not give a percentage for **5–9 days** ("configured policy"); default **50 %**, change with Terraform variable `refund_pct_5_to_9`. |
| 11 | Separate admin portal with separate authentication + backend-enforced authorization; overview (7 stats); package management (add/edit/delete/upload images/price/availability/itinerary/enable-disable); bookings (view/search/filter destination, date, status/confirm/cancel); users (view/search/history); payments (view/search/status/track); refunds (view/approve/reject/update status); reports (5 items) | ✅ ⚠️ | `pages/admin/*`, `handlers/admin*.js`. Separate Cognito pool + API authorizer + login page + layout; it is served from the same site under `/admin`. Admin confirm requires a verified payment reference. "Update refund status" = approve / reject. |
| 12 | 7 tables with the listed attributes, partition/sort keys and indexes, no unnecessary scans | ✅ | `infra/dynamodb.tf`, `docs/ARCHITECTURE.md` |
| 13 | Node.js Lambdas for all 18 listed functions with validation, errors, logging, auth, authorization, secure responses, CORS | ✅ | `backend/src` (29 API routes served by 9 Lambda functions via `src/routes/*`, plus the Cognito trigger; includes payment initiate, admin me/uploads/payments/reports/reminders/confirm). "Register/Authentication integration" = Cognito post-confirmation trigger. |
| 14 | All 20 listed endpoints, protected by Cognito authorizers + role checks | ✅ | `infra/api.tf` – 3 API Gateways (public / customer / admin), 29 routes in total |
| 15 | Email (SMTP): registration, booking, payment, cancellation, refund, reminders | ⚠️ | `lib/notify.js` (nodemailer). Needs your SMTP account and the password stored in SSM. Reminders: admin button or optional schedule. |
| 16 | Security list (Cognito, backend roles, API auth, least-privilege IAM, env vars, validation, private S3, CloudFront, no keys/secrets in frontend, no direct DynamoDB from browser, secure payment verification, booking protection) | ✅ | see README "Key behaviours", `infra/lambda.tf`, `infra/s3.tf` |
| 17 | Deployment guide with exact Console steps; S3 + CloudFront; Lambda, API, DynamoDB, Cognito, SMTP email; Route 53 | ✅ | `docs/DEPLOYMENT.md` (Terraform path + manual Console path) |
| 18 | Deliverables 1–17 | ✅ | frontend, admin frontend, Lambda code, API config (`api.tf`), table design, Cognito config, S3/CloudFront, SMTP email, IAM, env vars, folder structure, deployment guide, testing guide, sample data, admin setup script, API examples, validation/error handling |

## Deliberate choices you may want to review
1. **Two Cognito pools** (customers vs admins) rather than one pool with groups – a customer token can never reach admin routes.
2. **Children are charged the same per-person price** as adults (the prompt's example multiplies price × travellers).
3. **Reviews** are allowed for customers with a *Confirmed* (paid) booking for the package, one per package.
4. **Contact form** opens the visitor's email app (no contact API was requested).
5. **Receipts** are downloaded as an HTML file generated in the browser from server data.
