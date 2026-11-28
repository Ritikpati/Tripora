# Deployment guide

## 0. Prerequisites
* An AWS account and credentials (`aws configure`) with permission to create IAM roles, Lambda, API Gateway, DynamoDB, Cognito, S3, CloudFront, SSM Parameter Store (and Route 53/ACM for a custom domain).
* Terraform **1.10 or newer**, AWS CLI v2, Node.js 20+ (22 recommended), bash, and an **SMTP account** (host, port, user name, password) from your email provider.
* Region: `us-east-1` by default (change `aws_region`). CloudFront certificates are always created in us-east-1 automatically.

## 1. Deploy with Terraform (recommended)

```bash
cd backend && npm install && npm run build && cd ..   # bundles the Lambda code + nodemailer into backend/dist
cd infra
cp terraform.tfvars.example terraform.tfvars    # set smtp_host, smtp_username, mail_from ...
terraform init
terraform validate
terraform plan
terraform apply
```
What Terraform creates (roughly 400 resources – expect a long plan): 7 DynamoDB tables with GSIs, 2 Cognito pools + clients + `admin` group, 30 Lambda functions with their own IAM roles and log groups, the **three** REST APIs (public 2 routes, customer 9, admin 18, each with CORS, its own stage and – for customer/admin – its own Cognito authorizer), an SSM parameter for the SMTP password, 2 private S3 buckets, a CloudFront distribution (Origin Access Control, SPA fallback, `/images/*` behaviour) and `config.json` (the runtime settings the React app reads).

Useful outputs: `terraform output` (site_url, admin_portal_url, public_api_url, customer_api_url, admin_api_url, pool IDs, table names).

### 1.1 Seed sample packages
```bash
cd scripts && npm install
node seed-packages.mjs "$(terraform -chdir=../infra output -raw packages_table_name)" "$(terraform -chdir=../infra output -raw aws_region)"
```

### 1.2 Create the first admin
```bash
bash create-admin.sh admin@example.com "Site Admin" 'Str0ng!Passw0rd'
```
The script (1) creates the user in the **admin** Cognito pool with a verified email, (2) sets a permanent password, (3) adds the user to the `admin` group, and (4) inserts the matching row in the **Admins** table (`Status = Active`). Both the group and the row are required – the backend checks both.

Console equivalent: *Cognito → User pools → tripora-prod-admins → Create user* (tick "Mark email as verified", set a permanent password) → open the user → *Add user to group → admin*. Then *DynamoDB → Tables → tripora-prod-Admins → Explore items → Create item* with `AdminID` = the user's **sub** (shown on the user page), `Email`, `Name`, `Role` = `Owner`, `Status` = `Active`.

### 1.3 Build and publish the frontend
```bash
cd frontend
npm install
npm run build
aws s3 sync dist "s3://$(terraform -chdir=../infra output -raw site_bucket)" --delete --exclude config.json
aws cloudfront create-invalidation --distribution-id "$(terraform -chdir=../infra output -raw cloudfront_distribution_id)" --paths "/*"
```
`--exclude config.json` matters: Terraform owns that file. Open `terraform output site_url` (customer site) and `…/admin/login` (admin portal).

### 1.4 Email notifications (SMTP)
Tripora sends its own emails (welcome, booking, payment, cancellation, refund, reminders and admin alerts) through any SMTP server. Customers receive them immediately – there is no confirmation step.

1. In `terraform.tfvars` set `smtp_host`, `smtp_port` (587 recommended, 465 also works; port 25 is blocked from Lambda), `smtp_username` and `mail_from` (for example `"Tripora <no-reply@yourdomain.com>"` – it must be a sender your provider allows). Optionally set `admin_notification_email` for admin alerts. Then `terraform apply`.
2. Store the SMTP password once (it is never kept in Terraform state or code):
   ```bash
   aws ssm put-parameter --name "$(terraform -chdir=infra output -raw smtp_password_parameter)" \
     --type SecureString --overwrite --value 'YOUR_SMTP_PASSWORD'
   ```
   Lambda reads it at run time and caches it per container, so after changing the password wait a few minutes (or redeploy) for warm containers to pick it up.
3. Test: register a new customer – the welcome email should arrive. Failures never break bookings; they are logged to CloudWatch (`fn: notify.sendMail`).

Tips: Gmail needs an *App password* (2-step verification on); SendGrid/Mailgun/Brevo/Zoho work with the host + credentials they give you. For good inbox placement, send from a domain with SPF/DKIM set up at your provider. Leave `smtp_host` empty to switch emails off.

Note: the sign-up *verification code* and *forgot-password* emails are sent by Cognito itself, not by this SMTP setup.

### 1.5 Travel reminders
Admin portal → Overview → **Send travel reminders**, or set `enable_reminder_schedule = true` for a daily 09:00 IST run (EventBridge). Reminders go out `reminder_days_before` days ahead (default 2), once per booking.

## 2. Custom domain (Route 53)
1. Have a public hosted zone for your domain in Route 53 (*Route 53 → Hosted zones*).
2. In `terraform.tfvars` set `domain_name = "travel.example.com"` and `hosted_zone_name = "example.com"`.
3. `terraform apply`. Terraform requests an ACM certificate (us-east-1), creates the DNS validation records, waits for validation (a few minutes), attaches it to CloudFront and creates the A/AAAA alias records.
4. Set `cors_allow_origin = "https://travel.example.com"` and apply again to lock the API to your site.

If your domain's DNS is hosted elsewhere, leave both variables empty, use the CloudFront URL, and create a CNAME manually after adding an ACM certificate yourself.

## 3. GitHub Actions (optional CI/CD)
1. Create a state bucket once (name must be unique):
   ```bash
   aws s3api create-bucket --bucket YOUR-TF-STATE-BUCKET --region us-east-1
   aws s3api put-bucket-versioning --bucket YOUR-TF-STATE-BUCKET --versioning-configuration Status=Enabled
   ```
   (outside us-east-1 add `--create-bucket-configuration LocationConstraint=<region>`).
2. Create an IAM OIDC identity provider for `token.actions.githubusercontent.com` and an IAM role whose trust policy allows `repo:YOUR-ORG/YOUR-REPO:ref:refs/heads/main`. Attach permissions to manage the resources above (for a first run `AdministratorAccess` is simplest; tighten later).
3. In the repository add secrets `AWS_ROLE_ARN`, `TF_STATE_BUCKET`, and optional variables `AWS_REGION`, `DOMAIN_NAME`, `HOSTED_ZONE_NAME`, `ADMIN_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `MAIL_FROM`. Set the SMTP password with the `aws ssm put-parameter` command from 1.4 (not in GitHub).
4. Optional: run `npm install` once in `frontend/` and commit `package-lock.json` – the workflow then uses `npm ci` for reproducible builds (without it, it falls back to `npm install`).
5. Push to `main`: tests → backend build → `terraform apply` → build → S3 sync → CloudFront invalidation. Seeding and admin creation are still one-time manual steps (1.1, 1.2).

## 4. Local development
```bash
cd frontend && npm install
# copy values from `terraform output` into public/config.json:
#   publicApiUrl, customerApiUrl, adminApiUrl, userPoolId, userPoolClientId, adminPoolId, adminPoolClientId
#   and set "imagesBaseUrl" to https://<cloudfront domain> so uploaded images display
npm run dev          # http://localhost:5173
```
Set `cors_allow_origin = "*"` (default) while developing locally.

## 5. Manual AWS Console deployment (what Terraform automates)
Use this only if you cannot run Terraform. Names are suggestions; keep them consistent. Region: one region for everything (CloudFront/ACM resources are global/us-east-1).

1. **DynamoDB** → *Create table* ×7, all *On-demand*. For each, add the global secondary indexes (projection **All**):

   | Table (partition key) | Global secondary indexes (partition key, sort key) |
   |---|---|
   | Users (`UserID`) | Email-index (`Email`) |
   | Admins (`AdminID`) | Email-index (`Email`) |
   | Packages (`PackageID`) | Status-CreatedAt-index (`Status`, `CreatedAt`) |
   | Bookings (`BookingID`) | UserID-CreatedAt-index (`UserID`, `CreatedAt`); BookingStatus-CreatedAt-index (`BookingStatus`, `CreatedAt`); BookingStatus-TravelDate-index (`BookingStatus`, `TravelDate`) |
   | Payments (`PaymentID`) | BookingID-CreatedAt-index (`BookingID`, `CreatedAt`); PaymentStatus-CreatedAt-index (`PaymentStatus`, `CreatedAt`) |
   | Refunds (`RefundID`) | BookingID-RequestedAt-index (`BookingID`, `RequestedAt`); RefundStatus-RequestedAt-index (`RefundStatus`, `RequestedAt`) |
   | Reviews (`ReviewID`) | PackageID-CreatedAt-index (`PackageID`, `CreatedAt`) |

   All keys and index keys are type **String**. Turn on point-in-time recovery for each table.
2. **Systems Manager → Parameter Store** → *Create parameter* → name `/tripora/prod/smtp-password`, type **SecureString**, value = your SMTP password.
3. **S3** → create two buckets (Block all public access ON): `…-site-…` and `…-images-…`.
4. **Cognito** → *Create user pool* (customers): sign-in option *Email*, self-registration ON, required attributes `name`, `email`, `phone_number`, email verification via Cognito, password policy ≥8 with upper/lower/number/symbol, **public client** (no secret) with flows *ALLOW_USER_SRP_AUTH*, *ALLOW_USER_PASSWORD_AUTH*, *ALLOW_REFRESH_TOKEN_AUTH*. Create a second pool for admins: self-registration OFF, same client settings, and a group named `admin`.
5. **IAM** → one role per Lambda (trust: Lambda) with `AWSLambdaBasicExecutionRole` plus an inline policy limited to the tables/actions listed for that function in `infra/lambda.tf` (the `tables`, `mail`, `s3` fields; `mail = true` means `ssm:GetParameter` on the SMTP password parameter).
6. **Lambda** → create each function listed in `infra/lambda.tf` (Node.js 22, arm64): run `npm install && npm run build` in `backend/` and upload `backend/dist` zipped (the zip must contain `handlers/`, `lib/` and `node_modules/` at its root), set the handler (for example `handlers/packages.listPackages`) and the environment variables from `docs/ARCHITECTURE.md` (including the `SMTP_*` and `MAIL_FROM` ones). Attach `postConfirmation` to the customer pool (*User pool → Extensions → Lambda triggers → Post confirmation*).
7. **API Gateway** → *Create API → REST API (Build)* **three times**, all Regional: `tripora-prod-public-api`, `tripora-prod-customer-api`, `tripora-prod-admin-api`. Create the resources/methods from the route table in `docs/ARCHITECTURE.md` in the API named in its *API* column, using **Lambda proxy integration**. Create a *Cognito authorizer* in the customer API (customer pool) and one in the admin API (admin pool), token source `Authorization`, and attach them to every method of those APIs (the public API has none). Enable CORS on every resource, add CORS headers to the *Default 4XX/5XX gateway responses* of each API, then *Deploy API* of each to a stage named `prod`.
8. **CloudFront** → *Create distribution*: origin 1 = site bucket with **Origin access control**; origin 2 = images bucket (same OAC) with behaviour `images/*`; default root object `index.html`; custom error responses 403 and 404 → `/index.html` with 200; viewer protocol *Redirect HTTP to HTTPS*. Copy the generated bucket policies onto both buckets.
9. **config.json**: create `config.json` in the site bucket with `publicApiUrl`, `customerApiUrl`, `adminApiUrl` (the three stage invoke URLs), `userPoolId`, `userPoolClientId`, `adminPoolId`, `adminPoolClientId`, `paymentMode` = `simulation`, `imagesBaseUrl` = `""`.
10. **Frontend**: build and upload `dist/` to the site bucket, then invalidate `/*`.
11. **Route 53**: request a certificate in ACM (us-east-1), add the CNAME validation records, attach it to CloudFront with your domain as alternate domain name, then create an **A (alias)** and **AAAA (alias)** record pointing to the distribution.

## 6. Updating
* Backend change → `cd backend && npm run build`, then `terraform apply` (the zip hash changes, all functions update).
* Frontend change → rebuild, `s3 sync`, invalidate.
* Remove everything: `terraform destroy` (buckets are `force_destroy`, tables are deleted – export data first).
