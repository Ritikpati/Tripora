# Optional daily travel-reminder schedule (EventBridge). Off by default; admins can also trigger reminders from the portal.
resource "aws_cloudwatch_event_rule" "reminders" {
  count               = var.enable_reminder_schedule ? 1 : 0
  name                = "${local.name}-daily-reminders"
  description         = "Daily travel reminders (03:30 UTC = 09:00 IST)"
  schedule_expression = "cron(30 3 * * ? *)"
}

resource "aws_cloudwatch_event_target" "reminders" {
  count = var.enable_reminder_schedule ? 1 : 0
  rule  = aws_cloudwatch_event_rule.reminders[0].name
  arn   = aws_lambda_function.fn["admin_send_reminders"].arn
}

resource "aws_lambda_permission" "reminders" {
  count         = var.enable_reminder_schedule ? 1 : 0
  statement_id  = "AllowEventBridgeInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn["admin_send_reminders"].function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.reminders[0].arn
}
