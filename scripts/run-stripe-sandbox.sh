#!/usr/bin/env bash
set -euo pipefail

repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
: "${STRIPE_SECRET_KEY:?Set a Stripe sandbox API key in this environment}"
: "${STRIPE_WEBHOOK_SECRET:?Set the Stripe CLI sandbox listener signing secret in this environment}"
: "${TIER_2_STRIPE_PRICE_ID:?Set the sandbox CAD 9.99 monthly Price ID}"
: "${TIER_3_STRIPE_PRICE_ID:?Set the sandbox CAD 19.99 monthly Price ID}"
: "${ADMIN_PASSWORD:?Set a new password for the isolated sandbox admin}"
: "${CLIENT_PASSWORD:?Set a new password for the synthetic sandbox customer}"
case "$STRIPE_SECRET_KEY" in
  sk_test_*|rk_test_*) ;;
  *) echo "A Stripe test API key is required." >&2; exit 1 ;;
esac

export STRIPE_SANDBOX_ENABLED=true
export SERVER_PORT="${SERVER_PORT:-8080}"
export APP_BASE_URL="${APP_BASE_URL:-http://localhost:$SERVER_PORT}"
export SPRING_DATASOURCE_URL='jdbc:h2:mem:workbench_stripe_sandbox;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE;INIT=CREATE SCHEMA IF NOT EXISTS electrical_workbench_sandbox\;SET SCHEMA electrical_workbench_sandbox'
export SPRING_DATASOURCE_DRIVER=org.h2.Driver
export SPRING_DATASOURCE_USERNAME=sa
export SPRING_DATASOURCE_PASSWORD=''
export ADMIN_USERNAME=stripe-sandbox-admin
export CLIENT_USERNAME=stripe-sandbox-tester
export CLIENT_DISPLAY_NAME='Stripe Sandbox Tester'
export SERVER_ADDRESS=127.0.0.1
exec "${MAVEN_BIN:-mvn}" -f "$repo_dir/portal/pom.xml" spring-boot:run
