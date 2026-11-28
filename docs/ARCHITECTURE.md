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

| Method & path | Lambda | Auth |
|---|---|---|
| GET /packages | get_packages | none |
| GET /packages/{packageId} | get_package | none |
| POST /bookings | create_booking | user |
| GET /bookings | list_bookings | user |
| GET /bookings/{bookingId} | get_booking | user |
| POST /bookings/{bookingId}/cancel | cancel_booking | user |
| POST /payments/initiate | initiate_payment | user |
| POST /payments/verify | verify_payment | user |
| GET /profile · PUT /profile | get_profile · update_profile | user |
| POST /reviews | submit_review | user |
| GET /admin/me | admin_me | admin |
| GET /admin/dashboard | admin_dashboard | admin |
| GET /admin/reports | admin_reports | admin |
| POST /admin/reminders/send | admin_send_reminders | admin |
| GET · POST /admin/packages | admin_list_packages · admin_create_package | admin |
| PUT · DELETE /admin/packages/{packageId} | admin_update_package · admin_delete_package | admin |
| POST /admin/uploads | admin_upload_image | admin |
| GET /admin/bookings | admin_list_bookings | admin |
| POST /admin/bookings/{bookingId}/confirm · /cancel | admin_confirm_booking · admin_cancel_booking | admin |
| GET /admin/users | admin_list_users | admin |
| GET /admin/users/{userId}/bookings | admin_user_bookings | admin |
| GET /admin/payments | admin_list_payments | admin |
| GET /admin/refunds | admin_list_refunds | admin |
| POST /admin/refunds/{refundId}/approve · /reject | admin_approve_refund · admin_reject_refund | admin |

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
