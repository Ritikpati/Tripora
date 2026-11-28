# API testing examples

Set these first (values from `terraform output`):
```bash
PUBLIC_API=$(terraform -chdir=infra output -raw public_api_url)
CUSTOMER_API=$(terraform -chdir=infra output -raw customer_api_url)
ADMIN_API=$(terraform -chdir=infra output -raw admin_api_url)
USER_CLIENT=$(terraform -chdir=infra output -raw user_pool_client_id)
ADMIN_CLIENT=$(terraform -chdir=infra output -raw admin_user_pool_client_id)
REGION=$(terraform -chdir=infra output -raw aws_region)
```

## Get tokens (the clients allow USER_PASSWORD_AUTH for testing)
```bash
USER_TOKEN=$(aws cognito-idp initiate-auth --region $REGION --auth-flow USER_PASSWORD_AUTH \
  --client-id $USER_CLIENT --auth-parameters USERNAME=you@example.com,PASSWORD='YourPassw0rd!' \
  --query AuthenticationResult.IdToken --output text)

ADMIN_TOKEN=$(aws cognito-idp initiate-auth --region $REGION --auth-flow USER_PASSWORD_AUTH \
  --client-id $ADMIN_CLIENT --auth-parameters USERNAME=admin@example.com,PASSWORD='Str0ng!Passw0rd' \
  --query AuthenticationResult.IdToken --output text)
```
Use the **ID token** (not the access token) in the `Authorization` header, without a "Bearer" prefix.

## Public
```bash
curl "$PUBLIC_API/packages"
curl "$PUBLIC_API/packages?destination=goa&sort=price_asc"
curl "$PUBLIC_API/packages/PK-1001"
```

## Customer
```bash
# create a booking (use a future date)
curl -X POST "$CUSTOMER_API/bookings" -H "Authorization: $USER_TOKEN" -H "Content-Type: application/json" -d '{
  "packageId":"PK-1003","customerName":"Asha Rao","email":"asha@example.com","phone":"9876543210",
  "travelDate":"2027-03-10","returnDate":"2027-03-13","adults":2,"children":0,
  "pickupLocation":"Hyderabad","specialRequests":"Vegetarian meals"}'

curl "$CUSTOMER_API/bookings" -H "Authorization: $USER_TOKEN"
BOOKING=TM-XXXXXXXX-XXXXXX      # from the create response
curl "$CUSTOMER_API/bookings/$BOOKING" -H "Authorization: $USER_TOKEN"

# test payment: initiate, then verify (simulation mode)
curl -X POST "$CUSTOMER_API/payments/initiate" -H "Authorization: $USER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"bookingId\":\"$BOOKING\",\"method\":\"UPI\"}"
PAYMENT=PAY-XXXXXXXX-XXXXXXXX   # from the initiate response
curl -X POST "$CUSTOMER_API/payments/verify" -H "Authorization: $USER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"paymentId\":\"$PAYMENT\",\"simulateResult\":\"success\"}"

# cancel (refund computed by Lambda)
curl -X POST "$CUSTOMER_API/bookings/$BOOKING/cancel" -H "Authorization: $USER_TOKEN" -H "Content-Type: application/json" -d '{"reason":"Plans changed"}'

curl "$CUSTOMER_API/profile" -H "Authorization: $USER_TOKEN"
curl -X PUT "$CUSTOMER_API/profile" -H "Authorization: $USER_TOKEN" -H "Content-Type: application/json" -d '{"name":"Asha Rao","phone":"9876543210","address":"Hyderabad"}'

curl -X POST "$CUSTOMER_API/reviews" -H "Authorization: $USER_TOKEN" -H "Content-Type: application/json" -d '{"packageId":"PK-1003","rating":5,"review":"Wonderful backwaters trip!"}'
```

## Admin
```bash
curl "$ADMIN_API/admin/me" -H "Authorization: $ADMIN_TOKEN"
curl "$ADMIN_API/admin/dashboard" -H "Authorization: $ADMIN_TOKEN"
curl "$ADMIN_API/admin/bookings?status=Confirmed&destination=goa" -H "Authorization: $ADMIN_TOKEN"
curl "$ADMIN_API/admin/users?search=asha" -H "Authorization: $ADMIN_TOKEN"
curl "$ADMIN_API/admin/payments?status=SUCCESS" -H "Authorization: $ADMIN_TOKEN"
curl "$ADMIN_API/admin/refunds?status=Pending" -H "Authorization: $ADMIN_TOKEN"
curl "$ADMIN_API/admin/reports?months=6" -H "Authorization: $ADMIN_TOKEN"

curl -X POST "$ADMIN_API/admin/packages" -H "Authorization: $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{
  "Name":"Ladakh Explorer","Destination":"Ladakh","Description":"High passes, monasteries and Pangong Lake.",
  "Price":24999,"Duration":"6 Days / 5 Nights","AvailableSeats":15,"Status":"Active",
  "Images":["https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1200&q=80"],
  "Inclusions":["Hotel","Breakfast and dinner"],"Exclusions":["Airfare"],
  "Itinerary":[{"day":1,"title":"Arrive in Leh","description":"Acclimatise."}],"Hotel":"3-star in Leh","Transport":"Private SUV"}'

curl -X PUT "$ADMIN_API/admin/packages/PK-1001" -H "Authorization: $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"Price":8499,"AvailableSeats":35}'
curl -X DELETE "$ADMIN_API/admin/packages/PK-XXXXXXXX" -H "Authorization: $ADMIN_TOKEN"

curl -X POST "$ADMIN_API/admin/refunds/RF-XXXXXXXX-XXXXXXXX/approve" -H "Authorization: $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"note":"Refunded via UPI ref 12345"}'
curl -X POST "$ADMIN_API/admin/refunds/RF-XXXXXXXX-XXXXXXXX/reject"  -H "Authorization: $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"note":"Not eligible"}'
curl -X POST "$ADMIN_API/admin/bookings/$BOOKING/confirm" -H "Authorization: $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"paymentReference":"NEFT-778899"}'
curl -X POST "$ADMIN_API/admin/reminders/send" -H "Authorization: $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{}'
```

## Security tests (all must fail as shown)
```bash
curl -i "$CUSTOMER_API/bookings"                                                  # 401 – no token
curl -i "$ADMIN_API/admin/dashboard" -H "Authorization: $USER_TOKEN"            # 401 – customer token rejected by the admin authorizer
curl -i "$CUSTOMER_API/bookings" -H "Authorization: $ADMIN_TOKEN"                  # 401 – admin token rejected by the customer authorizer
curl -i "$CUSTOMER_API/bookings/SOMEONE-ELSES-ID" -H "Authorization: $USER_TOKEN" # 404 – not your booking
curl -i -X POST "$CUSTOMER_API/bookings" -H "Authorization: $USER_TOKEN" -H "Content-Type: application/json" -d '{"packageId":"PK-1001","totalAmount":1}'  # 400 – missing fields; totalAmount is never read
```
A user who is in the `admin` group but has no active row in the Admins table gets **403** on every admin route.
