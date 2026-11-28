#!/usr/bin/env bash
# Usage: ./create-admin.sh <email> "<Full Name>" '<Password>' [terraform-dir]
# Creates an admin in the ADMIN Cognito user pool, adds it to the "admin" group and records it in the Admins table.
# Needs: AWS CLI v2 configured for the same account/region, and `terraform apply` already completed.
set -euo pipefail

EMAIL="${1:?email required}"
NAME="${2:?full name required}"
PASSWORD="${3:?password required (min 8 chars, upper, lower, number, symbol)}"
TF_DIR="${4:-$(dirname "$0")/../infra}"

POOL_ID="$(terraform -chdir="$TF_DIR" output -raw admin_user_pool_id)"
TABLE="$(terraform -chdir="$TF_DIR" output -raw admins_table_name)"
REGION="$(terraform -chdir="$TF_DIR" output -raw aws_region)"

echo "Creating admin $EMAIL in pool $POOL_ID ..."
aws cognito-idp admin-create-user --region "$REGION" --user-pool-id "$POOL_ID" --username "$EMAIL" \
  --user-attributes "Name=email,Value=$EMAIL" "Name=email_verified,Value=true" "Name=name,Value=$NAME" \
  --message-action SUPPRESS >/dev/null

aws cognito-idp admin-set-user-password --region "$REGION" --user-pool-id "$POOL_ID" --username "$EMAIL" \
  --password "$PASSWORD" --permanent

aws cognito-idp admin-add-user-to-group --region "$REGION" --user-pool-id "$POOL_ID" --username "$EMAIL" --group-name admin

SUB="$(aws cognito-idp admin-get-user --region "$REGION" --user-pool-id "$POOL_ID" --username "$EMAIL" \
  --query "UserAttributes[?Name=='sub'].Value | [0]" --output text)"

NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
aws dynamodb put-item --region "$REGION" --table-name "$TABLE" --item "{
  \"AdminID\": {\"S\": \"$SUB\"},
  \"Email\": {\"S\": \"$EMAIL\"},
  \"Name\": {\"S\": \"$NAME\"},
  \"Role\": {\"S\": \"Owner\"},
  \"Status\": {\"S\": \"Active\"},
  \"CreatedAt\": {\"S\": \"$NOW\"}
}"
echo "Admin ready. Sign in at /admin/login with $EMAIL"
