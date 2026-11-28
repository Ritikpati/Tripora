# SMTP settings for email notifications.
# The password is stored in SSM Parameter Store as a SecureString. Terraform only creates the parameter with a placeholder
# and never overwrites the real value (ignore_changes), so the password never appears in code or Terraform state.
# Set it once after the first apply:
#   aws ssm put-parameter --name "/<project_name>/<environment>/smtp-password" --type SecureString --overwrite --value 'YOUR_SMTP_PASSWORD'
resource "aws_ssm_parameter" "smtp_password" {
  name        = local.smtp_password_param
  description = "SMTP password used by Tripora to send email notifications"
  type        = "SecureString"
  value       = "CHANGE_ME"

  lifecycle {
    ignore_changes = [value]
  }
}
