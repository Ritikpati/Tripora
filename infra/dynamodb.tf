# Seven DynamoDB tables (on-demand billing, point-in-time recovery, encrypted at rest).
# Every access pattern used by the Lambda code is served by a key or a GSI - no table scans except the
# admin user list / user count.
locals {
  tables = {
    users = {
      name  = "Users"
      hash  = "UserID"
      attrs = { UserID = "S", Email = "S" }
      gsis  = [{ name = "Email-index", hash = "Email", range = null }]
    }
    admins = {
      name  = "Admins"
      hash  = "AdminID"
      attrs = { AdminID = "S", Email = "S" }
      gsis  = [{ name = "Email-index", hash = "Email", range = null }]
    }
    packages = {
      name  = "Packages"
      hash  = "PackageID"
      attrs = { PackageID = "S", Status = "S", CreatedAt = "S" }
      gsis  = [{ name = "Status-CreatedAt-index", hash = "Status", range = "CreatedAt" }]
    }
    bookings = {
      name  = "Bookings"
      hash  = "BookingID"
      attrs = { BookingID = "S", UserID = "S", CreatedAt = "S", BookingStatus = "S", TravelDate = "S" }
      gsis = [
        { name = "UserID-CreatedAt-index", hash = "UserID", range = "CreatedAt" },
        { name = "BookingStatus-CreatedAt-index", hash = "BookingStatus", range = "CreatedAt" },
        { name = "BookingStatus-TravelDate-index", hash = "BookingStatus", range = "TravelDate" },
      ]
    }
    payments = {
      name  = "Payments"
      hash  = "PaymentID"
      attrs = { PaymentID = "S", BookingID = "S", CreatedAt = "S", PaymentStatus = "S" }
      gsis = [
        { name = "BookingID-CreatedAt-index", hash = "BookingID", range = "CreatedAt" },
        { name = "PaymentStatus-CreatedAt-index", hash = "PaymentStatus", range = "CreatedAt" },
      ]
    }
    refunds = {
      name  = "Refunds"
      hash  = "RefundID"
      attrs = { RefundID = "S", BookingID = "S", RequestedAt = "S", RefundStatus = "S" }
      gsis = [
        { name = "BookingID-RequestedAt-index", hash = "BookingID", range = "RequestedAt" },
        { name = "RefundStatus-RequestedAt-index", hash = "RefundStatus", range = "RequestedAt" },
      ]
    }
    reviews = {
      name  = "Reviews"
      hash  = "ReviewID"
      attrs = { ReviewID = "S", PackageID = "S", CreatedAt = "S" }
      gsis  = [{ name = "PackageID-CreatedAt-index", hash = "PackageID", range = "CreatedAt" }]
    }
  }
}

resource "aws_dynamodb_table" "t" {
  for_each     = local.tables
  name         = "${local.name}-${each.value.name}"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = each.value.hash

  dynamic "attribute" {
    for_each = each.value.attrs
    content {
      name = attribute.key
      type = attribute.value
    }
  }

  dynamic "global_secondary_index" {
    for_each = each.value.gsis
    content {
      name            = global_secondary_index.value.name
      hash_key        = global_secondary_index.value.hash
      range_key       = global_secondary_index.value.range
      projection_type = "ALL"
    }
  }

  point_in_time_recovery {
    enabled = true
  }
}
