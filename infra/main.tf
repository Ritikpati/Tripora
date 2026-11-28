data "aws_caller_identity" "current" {}

locals {
  name        = "${var.project_name}-${var.environment}"
  account_id  = data.aws_caller_identity.current.account_id
  use_domain  = var.domain_name != "" && var.hosted_zone_name != ""
  site_domain = local.use_domain ? var.domain_name : aws_cloudfront_distribution.site.domain_name
}

# Packages backend/dist (built by `npm run build` in backend/: the source plus nodemailer) into one zip that every Lambda function shares (each function picks its own handler).
data "archive_file" "backend" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/dist"
  output_path = "${path.module}/.build/backend.zip"
}
