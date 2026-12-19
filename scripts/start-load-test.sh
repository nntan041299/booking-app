#!/usr/bin/env bash
# Runs the k6 booking load test (macOS). It creates real users and bookings,
# so use it only against a local or test environment.
# Usage: scripts/start-load-test.sh [extra k6 args]
# Settings (environment variables, all optional):
#   BASE_URL  API address   (default http://localhost:8080/booking-service/api)
#   PASSWORD  test password (default 123456789)
#   VUS, DURATION, PAY, SERVICE_ID, SEARCH_DAYS, MAX_ATTEMPTS are passed to k6 when set.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! command -v k6 >/dev/null 2>&1; then
  echo "k6 is not installed. Install it with: brew install k6" >&2
  exit 1
fi

BASE_URL="${BASE_URL:-http://localhost:8080/booking-service/api}"
PASSWORD="${PASSWORD:-123456789}"

args=(-e "BASE_URL=$BASE_URL" -e "PASSWORD=$PASSWORD")
for name in VUS DURATION PAY SERVICE_ID SEARCH_DAYS MAX_ATTEMPTS; do
  if [ -n "${!name:-}" ]; then
    args+=(-e "$name=${!name}")
  fi
done

echo "Running k6 against $BASE_URL"
exec k6 run "${args[@]}" "$@" "$REPO_ROOT/infra/load-tests/booking.js"
