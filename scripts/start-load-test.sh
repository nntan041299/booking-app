#!/usr/bin/env bash
# Restarts the backend with scripts/.env, waits until it is healthy,
# then runs the k6 booking load test (macOS). It creates real users and
# bookings, so use it only against a local or test environment.
# Usage: scripts/start-load-test.sh [extra k6 args]
# Settings (environment variables, all optional):
#   BASE_URL  API address   (default http://localhost:8080/booking-service/api)
#   BACKEND_PORT    port of the backend to stop (default 8080)
#   HEALTH_TIMEOUT  seconds to wait for the backend to be healthy (default 180)
#   PASSWORD  test password (default 123456789)
#   PAY, SERVICE_ID, SEARCH_DAYS, MAX_ATTEMPTS are passed to k6 when set.
set -euo pipefail

# ---- Load settings: edit these two lines to change the load ----
VUS=1        # users at the same time
DURATION=""  # for example "30s" or "5m"; empty = one iteration per user, then stop
# -----------------------------------------------------------------

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! command -v k6 >/dev/null 2>&1; then
  echo "k6 is not installed. Install it with: brew install k6" >&2
  exit 1
fi

if ! command -v mvn >/dev/null 2>&1; then
  echo "Maven is not installed. Install it with: brew install maven" >&2
  exit 1
fi

BASE_URL="${BASE_URL:-http://localhost:8080/booking-service/api}"
PASSWORD="${PASSWORD:-123456789}"
BACKEND_PORT="${BACKEND_PORT:-8080}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-180}"
ENV_FILE="$REPO_ROOT/scripts/.env"
LOG_FILE="$REPO_ROOT/booking-service/target/backend.log"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE. Copy scripts/.env.example to scripts/.env and fill it in." >&2
  exit 1
fi

listening() { lsof -nP -tiTCP:"$BACKEND_PORT" -sTCP:LISTEN 2>/dev/null || true; }

# ---- 1. Stop the running backend ----
pids="$(listening)"
if [ -n "$pids" ]; then
  echo "Stopping the backend on port $BACKEND_PORT (PID $(echo $pids))..."
  kill $pids 2>/dev/null || true
  for _ in $(seq 1 30); do
    [ -z "$(listening)" ] && break
    sleep 1
  done
  if [ -n "$(listening)" ]; then
    echo "It did not stop in 30 seconds, forcing it..."
    kill -9 $pids 2>/dev/null || true
    sleep 1
  fi
else
  echo "No backend is running on port $BACKEND_PORT."
fi

# ---- 2. Start a new backend with .env ----
mkdir -p "$(dirname "$LOG_FILE")"
echo "Starting the backend with $ENV_FILE (log: $LOG_FILE)..."
set -m  # own process group, so Ctrl+C on this script does not stop the backend
(
  cd "$REPO_ROOT/booking-service"
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
  exec nohup mvn -q spring-boot:run >"$LOG_FILE" 2>&1
) &
backend_pid=$!
set +m

# ---- 3. Wait until it is healthy ----
echo "Waiting for $BASE_URL/health (up to ${HEALTH_TIMEOUT}s)..."
waited=0
until curl -fs -o /dev/null "$BASE_URL/health"; do
  if ! kill -0 "$backend_pid" 2>/dev/null; then
    echo "The backend stopped while starting. Last log lines:" >&2
    tail -n 30 "$LOG_FILE" >&2
    exit 1
  fi
  if [ "$waited" -ge "$HEALTH_TIMEOUT" ]; then
    echo "The backend is not healthy after ${HEALTH_TIMEOUT}s. See $LOG_FILE" >&2
    exit 1
  fi
  sleep 2
  waited=$((waited + 2))
done
echo "The backend is healthy."

# ---- 4. Run the load test ----

args=(-e "BASE_URL=$BASE_URL" -e "PASSWORD=$PASSWORD" -e "VUS=$VUS")
if [ -n "$DURATION" ]; then
  args+=(-e "DURATION=$DURATION")
fi
for name in PAY SERVICE_ID SEARCH_DAYS MAX_ATTEMPTS; do
  if [ -n "${!name:-}" ]; then
    args+=(-e "$name=${!name}")
  fi
done

echo "Running k6 against $BASE_URL"
exec k6 run "${args[@]}" "$@" "$REPO_ROOT/infra/load-tests/booking.js"
