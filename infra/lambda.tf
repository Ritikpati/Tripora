locals {
  ddb_read  = ["dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query", "dynamodb:Scan"]
  ddb_write = ["dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query", "dynamodb:Scan", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:ConditionCheckItem", "dynamodb:BatchWriteItem"]

  smtp_password_param = "/${var.project_name}/${var.environment}/smtp-password"

  # One entry per Lambda function. `tables` lists exactly which tables the function may touch ("r" = read, "rw" = read/write).
  # Every function gets its own IAM role with only these permissions (least privilege).
  functions = {
    # --- Authentication integration (Cognito trigger) ---
    post_confirmation = { handler = "handlers/postConfirmation.handler", timeout = 15, memory = 256, mail = true, s3 = false, tables = { users = "rw" } }

    # --- Public / customer ---
    get_packages     = { handler = "handlers/packages.listPackages", timeout = 10, memory = 256, mail = false, s3 = false, tables = { packages = "r" } }
    get_package      = { handler = "handlers/packages.getPackage", timeout = 10, memory = 256, mail = false, s3 = false, tables = { packages = "r", reviews = "r" } }
    create_booking   = { handler = "handlers/bookings.createBooking", timeout = 15, memory = 256, mail = true, s3 = false, tables = { packages = "rw", bookings = "rw", users = "r" } }
    list_bookings    = { handler = "handlers/bookings.listBookings", timeout = 10, memory = 256, mail = false, s3 = false, tables = { bookings = "r" } }
    get_booking      = { handler = "handlers/bookings.getBooking", timeout = 10, memory = 256, mail = false, s3 = false, tables = { bookings = "r", payments = "r", refunds = "r", packages = "r" } }
    cancel_booking   = { handler = "handlers/bookings.cancelBooking", timeout = 20, memory = 256, mail = true, s3 = false, tables = { bookings = "rw", packages = "rw", payments = "r", refunds = "rw", users = "r" } }
    initiate_payment = { handler = "handlers/payments.initiatePayment", timeout = 10, memory = 256, mail = false, s3 = false, tables = { bookings = "r", payments = "rw" } }
    verify_payment   = { handler = "handlers/payments.verifyPayment", timeout = 15, memory = 256, mail = true, s3 = false, tables = { bookings = "rw", payments = "rw", users = "r" } }
    get_profile      = { handler = "handlers/profile.getProfile", timeout = 10, memory = 256, mail = false, s3 = false, tables = { users = "rw" } }
    update_profile   = { handler = "handlers/profile.updateProfile", timeout = 10, memory = 256, mail = false, s3 = false, tables = { users = "rw" } }
    submit_review    = { handler = "handlers/reviews.submitReview", timeout = 15, memory = 256, mail = false, s3 = false, tables = { reviews = "rw", bookings = "r", packages = "rw", users = "r" } }

    # --- Admin (every handler also re-checks the admin group + Admins table on the backend) ---
    admin_me               = { handler = "handlers/adminPeople.me", timeout = 10, memory = 256, mail = false, s3 = false, tables = { admins = "r" } }
    admin_dashboard        = { handler = "handlers/adminStats.dashboard", timeout = 30, memory = 512, mail = false, s3 = false, tables = { admins = "r", users = "r", packages = "r", bookings = "r", payments = "r", refunds = "r" } }
    admin_reports          = { handler = "handlers/adminStats.reports", timeout = 30, memory = 512, mail = false, s3 = false, tables = { admins = "r", bookings = "r", payments = "r" } }
    admin_send_reminders   = { handler = "handlers/adminStats.sendReminders", timeout = 60, memory = 256, mail = true, s3 = false, tables = { admins = "r", bookings = "rw", users = "r" } }
    admin_list_packages    = { handler = "handlers/adminPackages.listPackages", timeout = 10, memory = 256, mail = false, s3 = false, tables = { admins = "r", packages = "r" } }
    admin_create_package   = { handler = "handlers/adminPackages.createPackage", timeout = 10, memory = 256, mail = false, s3 = false, tables = { admins = "r", packages = "rw" } }
    admin_update_package   = { handler = "handlers/adminPackages.updatePackage", timeout = 10, memory = 256, mail = false, s3 = false, tables = { admins = "r", packages = "rw" } }
    admin_delete_package   = { handler = "handlers/adminPackages.deletePackage", timeout = 10, memory = 256, mail = false, s3 = false, tables = { admins = "r", packages = "rw" } }
    admin_upload_image     = { handler = "handlers/adminPackages.uploadImage", timeout = 20, memory = 512, mail = false, s3 = true, tables = { admins = "r" } }
    admin_list_bookings    = { handler = "handlers/adminBookings.listBookings", timeout = 15, memory = 256, mail = false, s3 = false, tables = { admins = "r", bookings = "r" } }
    admin_confirm_booking  = { handler = "handlers/adminBookings.confirmBooking", timeout = 15, memory = 256, mail = true, s3 = false, tables = { admins = "r", bookings = "rw", payments = "rw", users = "r" } }
    admin_cancel_booking   = { handler = "handlers/adminBookings.cancelBooking", timeout = 20, memory = 256, mail = true, s3 = false, tables = { admins = "r", bookings = "rw", packages = "rw", payments = "r", refunds = "rw", users = "r" } }
    admin_list_users       = { handler = "handlers/adminPeople.listUsers", timeout = 15, memory = 256, mail = false, s3 = false, tables = { admins = "r", users = "r" } }
    admin_user_bookings    = { handler = "handlers/adminPeople.userBookings", timeout = 10, memory = 256, mail = false, s3 = false, tables = { admins = "r", users = "r", bookings = "r" } }
    admin_list_payments    = { handler = "handlers/adminPeople.listPayments", timeout = 15, memory = 256, mail = false, s3 = false, tables = { admins = "r", payments = "r" } }
    admin_list_refunds     = { handler = "handlers/adminRefunds.listRefunds", timeout = 15, memory = 256, mail = false, s3 = false, tables = { admins = "r", refunds = "r" } }
    admin_approve_refund   = { handler = "handlers/adminRefunds.approveRefund", timeout = 15, memory = 256, mail = true, s3 = false, tables = { admins = "r", refunds = "rw", bookings = "rw", payments = "rw", users = "r" } }
    admin_reject_refund    = { handler = "handlers/adminRefunds.rejectRefund", timeout = 15, memory = 256, mail = true, s3 = false, tables = { admins = "r", refunds = "rw", bookings = "rw", users = "r" } }
  }

  # Plain configuration only - no secrets are stored in environment variables (the SMTP password lives in SSM Parameter Store).
  lambda_env = {
    TABLE_USERS          = aws_dynamodb_table.t["users"].name
    TABLE_ADMINS         = aws_dynamodb_table.t["admins"].name
    TABLE_PACKAGES       = aws_dynamodb_table.t["packages"].name
    TABLE_BOOKINGS       = aws_dynamodb_table.t["bookings"].name
    TABLE_PAYMENTS       = aws_dynamodb_table.t["payments"].name
    TABLE_REFUNDS        = aws_dynamodb_table.t["refunds"].name
    TABLE_REVIEWS        = aws_dynamodb_table.t["reviews"].name
    IMAGES_BUCKET        = aws_s3_bucket.images.bucket
    PAYMENT_MODE         = var.payment_mode
    REFUND_PCT_5_TO_9    = tostring(var.refund_pct_5_to_9)
    CORS_ORIGIN          = var.cors_allow_origin
    REMINDER_DAYS_BEFORE = tostring(var.reminder_days_before)
    SMTP_HOST            = var.smtp_host
    SMTP_PORT            = tostring(var.smtp_port)
    SMTP_USER            = var.smtp_username
    SMTP_PASSWORD_PARAM  = local.smtp_password_param
    MAIL_FROM            = var.mail_from
    ADMIN_NOTIFICATION_EMAIL = var.admin_notification_email
  }
}

data "aws_iam_policy_document" "assume_lambda" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "fn" {
  for_each = local.functions

  dynamic "statement" {
    for_each = each.value.tables
    content {
      sid       = "Table${title(statement.key)}"
      actions   = statement.value == "rw" ? local.ddb_write : local.ddb_read
      resources = [aws_dynamodb_table.t[statement.key].arn, "${aws_dynamodb_table.t[statement.key].arn}/index/*"]
    }
  }

  dynamic "statement" {
    for_each = each.value.mail ? [1] : []
    content {
      sid       = "ReadSmtpPassword"
      actions   = ["ssm:GetParameter"]
      resources = [aws_ssm_parameter.smtp_password.arn]
    }
  }

  dynamic "statement" {
    for_each = each.value.s3 ? [1] : []
    content {
      sid       = "UploadPackageImages"
      actions   = ["s3:PutObject"]
      resources = ["${aws_s3_bucket.images.arn}/images/*"]
    }
  }
}

resource "aws_iam_role" "fn" {
  for_each           = local.functions
  name               = "${local.name}-${replace(each.key, "_", "-")}-role"
  assume_role_policy = data.aws_iam_policy_document.assume_lambda.json
}

resource "aws_iam_role_policy_attachment" "basic_logs" {
  for_each   = local.functions
  role       = aws_iam_role.fn[each.key].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "fn" {
  for_each = local.functions
  name     = "access"
  role     = aws_iam_role.fn[each.key].id
  policy   = data.aws_iam_policy_document.fn[each.key].json
}

resource "aws_cloudwatch_log_group" "fn" {
  for_each          = local.functions
  name              = "/aws/lambda/${local.name}-${replace(each.key, "_", "-")}"
  retention_in_days = var.log_retention_days
}

resource "aws_lambda_function" "fn" {
  for_each = local.functions

  function_name    = "${local.name}-${replace(each.key, "_", "-")}"
  role             = aws_iam_role.fn[each.key].arn
  runtime          = var.lambda_runtime
  architectures    = ["arm64"]
  handler          = each.value.handler
  timeout          = each.value.timeout
  memory_size      = each.value.memory
  filename         = data.archive_file.backend.output_path
  source_code_hash = data.archive_file.backend.output_base64sha256

  environment {
    variables = local.lambda_env
  }

  depends_on = [
    aws_cloudwatch_log_group.fn,
    aws_iam_role_policy_attachment.basic_logs,
    aws_iam_role_policy.fn,
  ]
}
