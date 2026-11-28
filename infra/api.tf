# Three separate REST APIs (three API Gateways):
#   public   - catalogue only, no sign-in
#   customer - protected by the customer Cognito pool
#   admin    - protected by the admin Cognito pool (+ backend admin check in every Lambda)
locals {
  apis = {
    public   = { description = "Tripora public catalogue API (no sign-in)" }
    customer = { description = "Tripora customer API (customer Cognito pool)" }
    admin    = { description = "Tripora admin API (admin Cognito pool + backend role check)" }
  }
}

resource "aws_api_gateway_rest_api" "api" {
  for_each    = local.apis
  name        = "${local.name}-${each.key}-api"
  description = each.value.description

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_authorizer" "customer" {
  name            = "${local.name}-customer-authorizer"
  rest_api_id     = aws_api_gateway_rest_api.api["customer"].id
  type            = "COGNITO_USER_POOLS"
  provider_arns   = [aws_cognito_user_pool.users.arn]
  identity_source = "method.request.header.Authorization"
}

resource "aws_api_gateway_authorizer" "admin" {
  name            = "${local.name}-admin-authorizer"
  rest_api_id     = aws_api_gateway_rest_api.api["admin"].id
  type            = "COGNITO_USER_POOLS"
  provider_arns   = [aws_cognito_user_pool.admins.arn]
  identity_source = "method.request.header.Authorization"
}

locals {
  routes = {
    get_packages          = { api = "public", method = "GET", path = "packages", fn = "get_packages" }
    get_package           = { api = "public", method = "GET", path = "packages/{packageId}", fn = "get_package" }
    create_booking        = { api = "customer", method = "POST", path = "bookings", fn = "create_booking" }
    list_bookings         = { api = "customer", method = "GET", path = "bookings", fn = "list_bookings" }
    get_booking           = { api = "customer", method = "GET", path = "bookings/{bookingId}", fn = "get_booking" }
    cancel_booking        = { api = "customer", method = "POST", path = "bookings/{bookingId}/cancel", fn = "cancel_booking" }
    initiate_payment      = { api = "customer", method = "POST", path = "payments/initiate", fn = "initiate_payment" }
    verify_payment        = { api = "customer", method = "POST", path = "payments/verify", fn = "verify_payment" }
    get_profile           = { api = "customer", method = "GET", path = "profile", fn = "get_profile" }
    update_profile        = { api = "customer", method = "PUT", path = "profile", fn = "update_profile" }
    submit_review         = { api = "customer", method = "POST", path = "reviews", fn = "submit_review" }
    admin_me              = { api = "admin", method = "GET", path = "admin/me", fn = "admin_me" }
    admin_dashboard       = { api = "admin", method = "GET", path = "admin/dashboard", fn = "admin_dashboard" }
    admin_reports         = { api = "admin", method = "GET", path = "admin/reports", fn = "admin_reports" }
    admin_send_reminders  = { api = "admin", method = "POST", path = "admin/reminders/send", fn = "admin_send_reminders" }
    admin_list_packages   = { api = "admin", method = "GET", path = "admin/packages", fn = "admin_list_packages" }
    admin_create_package  = { api = "admin", method = "POST", path = "admin/packages", fn = "admin_create_package" }
    admin_update_package  = { api = "admin", method = "PUT", path = "admin/packages/{packageId}", fn = "admin_update_package" }
    admin_delete_package  = { api = "admin", method = "DELETE", path = "admin/packages/{packageId}", fn = "admin_delete_package" }
    admin_upload_image    = { api = "admin", method = "POST", path = "admin/uploads", fn = "admin_upload_image" }
    admin_list_bookings   = { api = "admin", method = "GET", path = "admin/bookings", fn = "admin_list_bookings" }
    admin_confirm_booking = { api = "admin", method = "POST", path = "admin/bookings/{bookingId}/confirm", fn = "admin_confirm_booking" }
    admin_cancel_booking  = { api = "admin", method = "POST", path = "admin/bookings/{bookingId}/cancel", fn = "admin_cancel_booking" }
    admin_list_users      = { api = "admin", method = "GET", path = "admin/users", fn = "admin_list_users" }
    admin_user_bookings   = { api = "admin", method = "GET", path = "admin/users/{userId}/bookings", fn = "admin_user_bookings" }
    admin_list_payments   = { api = "admin", method = "GET", path = "admin/payments", fn = "admin_list_payments" }
    admin_list_refunds    = { api = "admin", method = "GET", path = "admin/refunds", fn = "admin_list_refunds" }
    admin_approve_refund  = { api = "admin", method = "POST", path = "admin/refunds/{refundId}/approve", fn = "admin_approve_refund" }
    admin_reject_refund   = { api = "admin", method = "POST", path = "admin/refunds/{refundId}/reject", fn = "admin_reject_refund" }
  }

  # Every path prefix of every route needs its own API Gateway resource, per API (max depth here is 4).
  # Keys look like "admin|admin/refunds/{refundId}".
  prefix_list = flatten([
    for r in values(local.routes) : [
      for i in range(length(split("/", r.path))) : {
        key    = "${r.api}|${join("/", slice(split("/", r.path), 0, i + 1))}"
        api    = r.api
        prefix = join("/", slice(split("/", r.path), 0, i + 1))
      }
    ]
  ])
  prefix_groups = { for p in local.prefix_list : p.key => p... }
  all_prefixes  = { for k, v in local.prefix_groups : k => v[0] }

  prefixes_d1 = { for k, p in local.all_prefixes : k => p if length(split("/", p.prefix)) == 1 }
  prefixes_d2 = { for k, p in local.all_prefixes : k => p if length(split("/", p.prefix)) == 2 }
  prefixes_d3 = { for k, p in local.all_prefixes : k => p if length(split("/", p.prefix)) == 3 }
  prefixes_d4 = { for k, p in local.all_prefixes : k => p if length(split("/", p.prefix)) == 4 }

  resource_ids = merge(
    { for k, r in aws_api_gateway_resource.l1 : k => r.id },
    { for k, r in aws_api_gateway_resource.l2 : k => r.id },
    { for k, r in aws_api_gateway_resource.l3 : k => r.id },
    { for k, r in aws_api_gateway_resource.l4 : k => r.id },
  )

  cors_keys  = toset([for r in values(local.routes) : "${r.api}|${r.path}"])
  cors_paths = { for k in local.cors_keys : k => { api = split("|", k)[0], path = split("|", k)[1] } }
}

resource "aws_api_gateway_resource" "l1" {
  for_each    = local.prefixes_d1
  rest_api_id = aws_api_gateway_rest_api.api[each.value.api].id
  parent_id   = aws_api_gateway_rest_api.api[each.value.api].root_resource_id
  path_part   = each.value.prefix
}

resource "aws_api_gateway_resource" "l2" {
  for_each    = local.prefixes_d2
  rest_api_id = aws_api_gateway_rest_api.api[each.value.api].id
  parent_id   = aws_api_gateway_resource.l1["${each.value.api}|${join("/", slice(split("/", each.value.prefix), 0, 1))}"].id
  path_part   = element(split("/", each.value.prefix), 1)
}

resource "aws_api_gateway_resource" "l3" {
  for_each    = local.prefixes_d3
  rest_api_id = aws_api_gateway_rest_api.api[each.value.api].id
  parent_id   = aws_api_gateway_resource.l2["${each.value.api}|${join("/", slice(split("/", each.value.prefix), 0, 2))}"].id
  path_part   = element(split("/", each.value.prefix), 2)
}

resource "aws_api_gateway_resource" "l4" {
  for_each    = local.prefixes_d4
  rest_api_id = aws_api_gateway_rest_api.api[each.value.api].id
  parent_id   = aws_api_gateway_resource.l3["${each.value.api}|${join("/", slice(split("/", each.value.prefix), 0, 3))}"].id
  path_part   = element(split("/", each.value.prefix), 3)
}

# ---------- Methods + Lambda proxy integrations ----------
resource "aws_api_gateway_method" "route" {
  for_each      = local.routes
  rest_api_id   = aws_api_gateway_rest_api.api[each.value.api].id
  resource_id   = local.resource_ids["${each.value.api}|${each.value.path}"]
  http_method   = each.value.method
  authorization = each.value.api == "public" ? "NONE" : "COGNITO_USER_POOLS"
  authorizer_id = each.value.api == "customer" ? aws_api_gateway_authorizer.customer.id : (each.value.api == "admin" ? aws_api_gateway_authorizer.admin.id : null)
}

resource "aws_api_gateway_integration" "route" {
  for_each                = local.routes
  rest_api_id             = aws_api_gateway_rest_api.api[each.value.api].id
  resource_id             = local.resource_ids["${each.value.api}|${each.value.path}"]
  http_method             = aws_api_gateway_method.route[each.key].http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.fn[each.value.fn].invoke_arn
}

resource "aws_lambda_permission" "api" {
  for_each      = local.routes
  statement_id  = "AllowApiGateway-${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn[each.value.fn].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.api[each.value.api].execution_arn}/*/${each.value.method}/*"
}

# ---------- CORS preflight (OPTIONS) for every path ----------
resource "aws_api_gateway_method" "options" {
  for_each      = local.cors_paths
  rest_api_id   = aws_api_gateway_rest_api.api[each.value.api].id
  resource_id   = local.resource_ids[each.key]
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "options" {
  for_each    = local.cors_paths
  rest_api_id = aws_api_gateway_rest_api.api[each.value.api].id
  resource_id = local.resource_ids[each.key]
  http_method = aws_api_gateway_method.options[each.key].http_method
  type        = "MOCK"

  request_templates = {
    "application/json" = "{\"statusCode\": 200}"
  }
}

resource "aws_api_gateway_method_response" "options" {
  for_each    = local.cors_paths
  rest_api_id = aws_api_gateway_rest_api.api[each.value.api].id
  resource_id = local.resource_ids[each.key]
  http_method = aws_api_gateway_method.options[each.key].http_method
  status_code = "200"

  response_models = {
    "application/json" = "Empty"
  }

  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "options" {
  for_each    = local.cors_paths
  rest_api_id = aws_api_gateway_rest_api.api[each.value.api].id
  resource_id = local.resource_ids[each.key]
  http_method = aws_api_gateway_method.options[each.key].http_method
  status_code = aws_api_gateway_method_response.options[each.key].status_code

  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,POST,PUT,DELETE,OPTIONS'"
    "method.response.header.Access-Control-Allow-Origin"  = "'${var.cors_allow_origin}'"
  }

  depends_on = [aws_api_gateway_integration.options]
}

# CORS headers on gateway-generated errors (for example 401 from an authorizer) so the browser can read them.
resource "aws_api_gateway_gateway_response" "default_4xx" {
  for_each      = local.apis
  rest_api_id   = aws_api_gateway_rest_api.api[each.key].id
  response_type = "DEFAULT_4XX"

  response_parameters = {
    "gatewayresponse.header.Access-Control-Allow-Origin"  = "'${var.cors_allow_origin}'"
    "gatewayresponse.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
  }
}

resource "aws_api_gateway_gateway_response" "default_5xx" {
  for_each      = local.apis
  rest_api_id   = aws_api_gateway_rest_api.api[each.key].id
  response_type = "DEFAULT_5XX"

  response_parameters = {
    "gatewayresponse.header.Access-Control-Allow-Origin"  = "'${var.cors_allow_origin}'"
    "gatewayresponse.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
  }
}

# ---------- Deployment + stage (one per API) ----------
resource "aws_api_gateway_deployment" "api" {
  for_each    = local.apis
  rest_api_id = aws_api_gateway_rest_api.api[each.key].id

  triggers = {
    redeploy = sha1(jsonencode([
      { for k, r in local.routes : k => r if r.api == each.key },
      var.cors_allow_origin,
      [for k, m in aws_api_gateway_method.route : m.id if local.routes[k].api == each.key],
      [for k, i in aws_api_gateway_integration.route : i.id if local.routes[k].api == each.key],
      [for k, o in aws_api_gateway_integration_response.options : o.id if local.cors_paths[k].api == each.key],
      aws_api_gateway_gateway_response.default_4xx[each.key].id,
      aws_api_gateway_gateway_response.default_5xx[each.key].id,
      aws_api_gateway_authorizer.customer.id,
      aws_api_gateway_authorizer.admin.id,
    ]))
  }

  lifecycle {
    create_before_destroy = true
  }

  depends_on = [
    aws_api_gateway_integration.route,
    aws_api_gateway_integration_response.options,
    aws_api_gateway_gateway_response.default_4xx,
    aws_api_gateway_gateway_response.default_5xx,
  ]
}

resource "aws_api_gateway_stage" "api" {
  for_each      = local.apis
  rest_api_id   = aws_api_gateway_rest_api.api[each.key].id
  deployment_id = aws_api_gateway_deployment.api[each.key].id
  stage_name    = var.environment
}

resource "aws_api_gateway_method_settings" "all" {
  for_each    = local.apis
  rest_api_id = aws_api_gateway_rest_api.api[each.key].id
  stage_name  = aws_api_gateway_stage.api[each.key].stage_name
  method_path = "*/*"

  settings {
    metrics_enabled        = true
    throttling_burst_limit = 100
    throttling_rate_limit  = 50
  }
}
