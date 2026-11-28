output "aws_region" {
  value = var.aws_region
}

output "site_url" {
  description = "Open this URL to see the website."
  value       = "https://${local.site_domain}"
}

output "admin_portal_url" {
  value = "https://${local.site_domain}/admin/login"
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.site.id
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.site.domain_name
}

output "site_bucket" {
  value = aws_s3_bucket.site.bucket
}

output "images_bucket" {
  value = aws_s3_bucket.images.bucket
}

output "public_api_url" {
  value = aws_api_gateway_stage.api["public"].invoke_url
}

output "customer_api_url" {
  value = aws_api_gateway_stage.api["customer"].invoke_url
}

output "admin_api_url" {
  value = aws_api_gateway_stage.api["admin"].invoke_url
}

output "user_pool_id" {
  value = aws_cognito_user_pool.users.id
}

output "user_pool_client_id" {
  value = aws_cognito_user_pool_client.users.id
}

output "admin_user_pool_id" {
  value = aws_cognito_user_pool.admins.id
}

output "admin_user_pool_client_id" {
  value = aws_cognito_user_pool_client.admins.id
}

output "packages_table_name" {
  value = aws_dynamodb_table.t["packages"].name
}

output "admins_table_name" {
  value = aws_dynamodb_table.t["admins"].name
}

output "table_names" {
  value = { for k, t in aws_dynamodb_table.t : k => t.name }
}

output "smtp_password_parameter" {
  description = "SSM parameter that must hold the SMTP password (set it once with `aws ssm put-parameter ... --overwrite`)."
  value       = aws_ssm_parameter.smtp_password.name
}

output "route53_name_servers" {
  description = "Only relevant if you manage DNS elsewhere."
  value       = local.use_domain ? data.aws_route53_zone.zone[0].name_servers : []
}
