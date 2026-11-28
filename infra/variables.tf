variable "project_name" {
  description = "Prefix used for resource names (lowercase letters, numbers and hyphens)."
  type        = string
}

variable "environment" {
  description = "Environment name; also used as the API Gateway stage name."
  type        = string
}

variable "aws_region" {
  description = "AWS region for all regional services."
  type        = string
}

variable "domain_name" {
  description = "Optional custom domain for the website, e.g. travel.example.com. Leave empty to use the CloudFront domain."
  type        = string
}

variable "hosted_zone_name" {
  description = "Existing Route 53 public hosted zone that contains domain_name, e.g. example.com. Required when domain_name is set."
  type        = string
}

variable "smtp_host" {
  description = "SMTP server hostname, e.g. smtp.gmail.com, smtp.sendgrid.net or your provider's host. Leave empty to turn email notifications off."
  type        = string
}

variable "smtp_port" {
  description = "SMTP port: 587 (STARTTLS, recommended) or 465 (implicit TLS). Port 25 is blocked from AWS Lambda."
  type        = number

  validation {
    condition     = contains([465, 587, 2525], var.smtp_port)
    error_message = "smtp_port must be 587, 465 or 2525."
  }
}

variable "smtp_username" {
  description = "SMTP login user name. The matching password goes in SSM Parameter Store (see infra/smtp.tf)."
  type        = string
}

variable "mail_from" {
  description = "Sender shown on every email, e.g. \"Tripora <no-reply@yourdomain.com>\". Must be an address your SMTP provider allows you to send from."
  type        = string
}

variable "admin_notification_email" {
  description = "Optional email address that receives admin alerts (new bookings, refund requests)."
  type        = string
}

variable "payment_mode" {
  description = "'simulation' = clearly labelled test payments. Any other value disables payments until a real gateway is implemented."
  type        = string
}

variable "refund_pct_5_to_9" {
  description = "Refund percentage for cancellations 5 to 9 days before travel (the prompt leaves this to the configured policy)."
  type        = number

  validation {
    condition     = var.refund_pct_5_to_9 >= 0 && var.refund_pct_5_to_9 <= 100
    error_message = "refund_pct_5_to_9 must be between 0 and 100."
  }
}

variable "cors_allow_origin" {
  description = "Allowed CORS origin for the API. Use your site URL (https://...) in production; '*' is fine for testing."
  type        = string
}

variable "enable_reminder_schedule" {
  description = "Create a daily schedule that sends travel reminders. When false, an admin can trigger reminders from the portal."
  type        = bool
}

variable "reminder_days_before" {
  description = "Send travel reminders this many days before the travel date."
  type        = number
}

variable "lambda_runtime" {
  description = "Lambda Node.js runtime."
  type        = string
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention for Lambda functions."
  type        = number
}
