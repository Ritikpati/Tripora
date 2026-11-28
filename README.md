# Tripora – Explore the World

A complete tours & travels booking platform built only on **AWS serverless** services.

| Layer | Service |
|---|---|
| Frontend hosting | Amazon S3 (private) + Amazon CloudFront (HTTPS) |
| DNS (optional custom domain) | Amazon Route 53 (+ ACM certificate) |
| Authentication | Amazon Cognito – one pool for customers, a **separate** pool for admins |
| API | **3 Amazon API Gateways** (REST): public, customer and admin – the last two behind their own Cognito authorizer |
| Backend | AWS Lambda (Node.js 22) – 9 functions (each serves a group of routes), one least-privilege IAM role each |
| Database | Amazon DynamoDB – Users, Admins, Packages, Bookings, Payments, Refunds, Reviews |
| Notifications | Email over **SMTP** (nodemailer) – customer emails and admin alerts; SMTP password in SSM Parameter Store |
| Images | Private S3 bucket served through CloudFront (`/images/*`) |
| Infrastructure as code | Terraform (`infra/`) |

No EC2, RDS, ECS, EKS, Docker or servers are used. (Lambda logs go to CloudWatch Logs, and an optional daily reminder schedule uses EventBridge – both are built-in serverless plumbing; the schedule is **off** by default.)

## Folder structure

```
tripora/
├── backend/                 Node.js Lambda source (AWS SDK v3 ships with the runtime; nodemailer is bundled by `npm run build`)
│   ├── src/handlers/        one file per area, one exported handler per API route
│   ├── src/routes/          the 9 Lambda entry points (dispatch routes to handlers)
│   ├── src/lib/             auth, db, validation, refund policy, SMTP mailer, payment provider
│   └── test/                node:test suite with an in-memory DynamoDB stand-in
├── frontend/                React + Vite + Tailwind (customer site + /admin portal)
├── infra/                   Terraform: all AWS resources
├── data/packages.json       six sample packages (Goa, Manali, Kerala, Kashmir, Rajasthan, Bali)
├── scripts/                 seed-packages.mjs, create-admin.sh
├── docs/                    DEPLOYMENT, ARCHITECTURE, TESTING, API_TESTS, REQUIREMENTS_CHECKLIST
└── .github/workflows/       CI/CD (optional)
```

## Quick start (about 15 minutes)

```bash
# 1. Infrastructure + backend (needs AWS credentials and Terraform >= 1.10)
(cd backend && npm install && npm run build)
cd infra
cp terraform.tfvars.example terraform.tfvars   # set smtp_host, smtp_username, mail_from
terraform init
terraform apply                       # type "yes"

# 2. Sample packages
cd ../scripts && npm install
node seed-packages.mjs "$(terraform -chdir=../infra output -raw packages_table_name)" "$(terraform -chdir=../infra output -raw aws_region)"

# 3. Admin account
bash create-admin.sh admin@example.com "Site Admin" 'Str0ng!Passw0rd'

# 4. Frontend
cd ../frontend && npm install && npm run build
aws s3 sync dist "s3://$(terraform -chdir=../infra output -raw site_bucket)" --delete --exclude config.json
aws cloudfront create-invalidation --distribution-id "$(terraform -chdir=../infra output -raw cloudfront_distribution_id)" --paths "/*"

terraform -chdir=../infra output site_url
```

Full step-by-step instructions (including exact AWS Console steps and GitHub Actions) are in **docs/DEPLOYMENT.md**.

## Key behaviours

* **Booking amount** is always calculated on the server (`price × travellers`). Seats are reserved atomically (DynamoDB transaction) so a package cannot be over-booked.
* **Payments** run in clearly labelled **test mode** (`payment_mode = "simulation"`). No card numbers, CVV or credentials are collected or stored. A booking becomes *Confirmed* only inside the `verify` Lambda after the payment is validated. A real gateway can be plugged into `backend/src/lib/paymentProvider.js`.
* **Cancellation / refunds** are calculated in Lambda: ≥10 days 80 %, 5–9 days configurable (default 50 %), 2–4 days 10 %, within 1 day 0 %. A refund request is stored as *Pending*; it becomes *Approved/Refunded* only when an administrator confirms it.
* **Security:** two Cognito pools and two API Gateway authorizers (customer tokens cannot call `/admin/*`, admin tokens cannot call customer routes); every admin Lambda also checks the `admin` group **and** an active row in the Admins table; users can only read/cancel/pay their own bookings; no secrets in the frontend; no direct DynamoDB access from the browser; private S3 buckets; least-privilege IAM per function.

## Verification status (please read)

Done in the build environment: all 15 backend tests pass (`cd backend && npm test`) – refund tiers, ownership checks, payment flow, cancellation, refunds, admin authorization, reviews, reminders – using an in-memory DynamoDB stand-in; every frontend file parses and every import resolves; Terraform files are brace-balanced and every API route maps to an existing Lambda handler.

**Not possible in the build environment (no network / no AWS account):** running `terraform plan/apply`, `npm install`/`vite build`, and calling real AWS services. Run `terraform validate` and `terraform plan` first – if anything differs on your account (for example service limits or an organisation policy that blocks a resource), the message will point at the exact file. See docs/TESTING.md for the full end-to-end test script.

## Known limitations

* Seats are held by *Pending Payment* bookings until they are paid or cancelled (there is no automatic expiry).
* Email uses your own SMTP account: set `smtp_host`, `smtp_username`, `mail_from` and store the password in SSM (see docs/DEPLOYMENT.md §1.4). SMS notifications were removed with SNS.
* Cognito's built-in email sender is limited (about 50 emails/day). Use SES with Cognito for production volumes.
* Sample package photos are Unsplash URLs (a fallback image shows if one is unavailable); replace them from the admin portal.
