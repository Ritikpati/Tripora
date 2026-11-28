project_name = "tripora"
environment  = "prod"
aws_region   = "us-east-1"

domain_name      = ""
hosted_zone_name = ""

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