#!/usr/bin/env bash
# Starts Prometheus and Grafana (macOS, needs Docker Desktop).
# Usage: scripts/start-monitoring.sh
# Optional: GF_SECURITY_ADMIN_PASSWORD=... sets the Grafana password on its first start.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is not installed. Install Docker Desktop first." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Start Docker Desktop and try again." >&2
  exit 1
fi

cd "$REPO_ROOT/booking-service"
docker compose up -d prometheus grafana

echo
echo "Prometheus: http://localhost:9090  (targets: http://localhost:9090/targets)"
echo "Grafana:    http://localhost:3001"
echo "Stop with:  cd booking-service && docker compose stop prometheus grafana"
