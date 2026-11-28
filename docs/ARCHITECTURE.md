# Architecture reference

## DynamoDB design
Every table uses on-demand billing. "GSI" = global secondary index (projection ALL).

| Table | Key | GSIs | Used for |
|---|---|---|---|
| Users | `UserID` (Cognito sub) | `Email-index` | profile, admin user list |
| Admins | `AdminID` (Cognito sub of the admin pool user) | `Email-index` | backend admin authorization |
| Packages | `PackageID` | `Status-CreatedAt-index` | public list = query `Status = Active`; admin list = Active + Disabled |
| Bookings | `BookingID` | `UserID-CreatedAt-index`, `BookingStatus-CreatedAt-index`, `BookingStatus-TravelDate-index` | my bookings; admin filters; reminders |
| Payments | `PaymentID` | `BookingID-CreatedAt-index`, `PaymentStatus-CreatedAt-index` | booking detail; admin payments; revenue |
| Refunds | `RefundID` | `BookingID-RequestedAt-index`, `RefundStatus-RequestedAt-index` | booking detail; admin refund queue |
| Reviews | `ReviewID` = `PackageID#UserID` (one review per user per package) | `PackageID-CreatedAt-index` | package page |

Scans are used only for the admin user list and the user count (small, admin-only).

Booking statuses: `Pending Payment`, `Confirmed`, `Cancelled`, `Refund Processing`, `Refunded`. Payment statuses: `INITIATED`, `SUCCESS`, `FAILED`. Refund statuses: `Pending`, `Approved`, `Rejected`.
Seat accounting: creating a booking decrements `Packages.AvailableSeats` in the same transaction; cancelling restores it. Package ratings are aggregated in `RatingSum` / `RatingCount`.

## API Gateways (3 REST APIs, stage = `prod`)
| API | Name | Routes | Auth |
|---|---|---|---|
| public | `tripora-prod-public-api` | 2 | none |
| customer | `tripora-prod-customer-api` | 9 | customer Cognito pool authorizer |
| admin | `tripora-prod-admin-api` | 18 | admin Cognito pool authorizer + backend admin check |

## API routes
Auth: **none** = public API, **user** = customer API, **admin** = admin API (all `/admin/*` routes).

| Method & path | Lambda function | Auth |
|---|---|---|
| GET /packages · GET /packages/{packageId} | customer_catalog | none |
| POST /bookings · GET /bookings · GET /bookings/{bookingId} · POST /bookings/{bookingId}/cancel | customer_orders | user |
| POST /payments/initiate · POST /payments/verify | customer_orders | user |
| GET /profile · PUT /profile · POST /reviews | customer_catalog | user |
| GET · POST /admin/packages · PUT · DELETE /admin/packages/{packageId} · POST /admin/uploads | admin_catalog | admin |
| GET /admin/bookings · POST /admin/bookings/{bookingId}/confirm · /cancel · GET /admin/refunds · POST /admin/refunds/{refundId}/approve · /reject | admin_orders | admin |
| GET /admin/me · GET /admin/users · GET /admin/users/{userId}/bookings · GET /admin/payments | admin_insights | admin |
| GET /admin/dashboard · GET /admin/reports · POST /admin/reminders/send (and the optional daily schedule) | admin_insights | admin |
| Cognito Post-Confirmation trigger (welcome email) | post_confirmation | – |

**6 Lambda functions serve the 29 routes** (`post_confirmation`, `customer_catalog`, `customer_orders`, `admin_catalog`, `admin_orders`, `admin_insights`). Each function's code is `backend/src/routes/<name>.js`, a small dispatcher (`lib/router.js`) that looks at the method and route API Gateway matched and calls the right handler from `backend/src/handlers/`. A test (`test/routing.test.js`) checks that every route in `infra/api.tf` is served by exactly the function Terraform points it at.

`/payments/initiate` and the admin routes beyond the prompt's list (`/admin/me`, `/admin/packages` GET, `/admin/uploads`, `/admin/payments`, `/admin/reports`, `/admin/reminders/send`, `/admin/bookings/{id}/confirm|cancel`, `/admin/users/{id}/bookings`) are needed by the screens the prompt asks for.

Errors are JSON: `{"error":{"message":"…"}}` with 400 (validation), 401 (no/invalid token), 403 (not admin), 404 (not found or not yours), 409 (state conflict, e.g. seats gone, already cancelled), 501 (payments disabled), 500 (generic, details only in CloudWatch).

## Refund policy (Lambda – `backend/src/lib/policy.js`)
| Days before travel | Refund |
|---|---|
| 10 or more | 80 % |
| 5 – 9 | `refund_pct_5_to_9` (default 50 %) |
| 2 – 4 | 10 % |
| 0 – 1 | 0 % |
| passed | cancellation not allowed online |

Days are counted in India time. Cancelling an unpaid booking costs nothing and just releases the seats.

## IAM (least privilege)
One role per function. Permissions come from `infra/lambda.tf`:
* DynamoDB actions only on the listed tables (+ their indexes): read = Get/BatchGet/Query/Scan; write adds Put/Update/Delete/ConditionCheck/BatchWrite.
* `ssm:GetParameter` on the single SMTP-password parameter, only for functions that send email (`mail = true`). Those functions also get read access to the Users table to look up the customer's email address.
* `s3:PutObject` on `images/*` of the images bucket – only the image-upload function.
* `AWSLambdaBasicExecutionRole` for CloudWatch Logs.
No function can reach tables it does not need, and there are no access keys anywhere.

## Lambda environment variables (all functions)
`TABLE_USERS`, `TABLE_ADMINS`, `TABLE_PACKAGES`, `TABLE_BOOKINGS`, `TABLE_PAYMENTS`, `TABLE_REFUNDS`, `TABLE_REVIEWS`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD_PARAM` (the *name* of the SSM parameter), `MAIL_FROM`, `ADMIN_NOTIFICATION_EMAIL`, `IMAGES_BUCKET`, `PAYMENT_MODE` (`simulation`), `REFUND_PCT_5_TO_9`, `CORS_ORIGIN`, `REMINDER_DAYS_BEFORE`. None are secrets – the SMTP password is stored in SSM Parameter Store as a SecureString. (`AWS_REGION` is provided by Lambda.) Real gateway credentials, if you add a gateway later, belong in AWS Secrets Manager or SSM Parameter Store – never in the frontend or DynamoDB.

## Frontend runtime config (`/config.json`, written by Terraform)
`publicApiUrl`, `customerApiUrl`, `adminApiUrl`, `region`, `userPoolId`, `userPoolClientId`, `adminPoolId`, `adminPoolClientId`, `paymentMode`, `imagesBaseUrl`, `siteName` – public identifiers only.

## Notifications (SMTP email)
| Event | Recipient |
|---|---|
| Registration confirmed (welcome) | customer |
| Booking created / confirmed | customer (+ admin alert on confirmed) |
| Payment confirmed or failed | customer |
| Booking cancelled | customer (+ admin alert if a refund needs review) |
| Refund approved / rejected | customer |
| Travel reminder | customer |

Emails are sent with nodemailer over SMTP (STARTTLS on 587 or TLS on 465) to the address on the customer's account. Admin alerts go to `admin_notification_email`. Sending is best-effort: errors are logged and never fail the booking/payment request.
