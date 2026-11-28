# Tripora settings. This file is committed to the repo and used by GitHub Actions - it must contain NO secrets.
# (The SMTP password lives in AWS SSM Parameter Store - see docs/DEPLOYMENT.md, section 1.4.)
project_name = "tripora"
environment  = "prod"
aws_region   = "us-east-1"

# Custom domain: keep both "" to use the CloudFront URL
domain_name      = "travel"
hosted_zone_name = "364218292370.realhandsonlabs.net "

# Email over SMTP (smtp_host = "" turns email off)
smtp_host                = "smtp.gmail.com"
smtp_port                = 587
smtp_username            = "ritikranjanspiderhacker@gmail.com"
mail_from                = "Tripora <ritikranjanspiderhacker@gmail.com>"
admin_notification_email = "ritikranjanspiderhacker@gmail.com"

payment_mode             = "simulation"
refund_pct_5_to_9        = 50
cors_allow_origin        = "*"
enable_reminder_schedule = false
reminder_days_before     = 2
lambda_runtime           = "nodejs22.x"
log_retention_days       = 14
