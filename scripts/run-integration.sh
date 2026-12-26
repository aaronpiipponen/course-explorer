#!/usr/bin/env bash
# Run the PostgreSQL integration selection against a disposable Compose project of its own.
#
# Usage:
#   scripts/run-integration.sh [pytest arguments...]
#
# Without arguments the script runs `-m "integration and not slow and not live" tests`. Each run
# exports one project name, one free loopback port and two generated passwords, builds that project's
# database image, starts its database service, runs the selection and removes the project with its
# volume and image. Nothing is read from an environment file for the script's own values, no password
# is printed, and no other Compose project is named, so the run is independent of the site's stack.
set -euo pipefail

CHECKOUT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE=(uv run python -m course_explorer_admin.compose)

free_port() {
    python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()'
}

generate_password() {
    head -c 24 /dev/urandom | base64 | tr -d '/+='
}

export COMPOSE_PROJECT_NAME="course-explorer-it-$(python3 -c 'import secrets; print(secrets.token_hex(6))')"
export POSTGRES_PORT="$(free_port)"
export POSTGRES_PASSWORD="$(generate_password)"
export FEEDBACK_POSTGRES_PASSWORD="$(generate_password)"
export POSTGRES_DB="course_explorer_test"

cleanup() {
    "${COMPOSE[@]}" --non-interactive -- down --volumes --remove-orphans --rmi local
}
trap cleanup EXIT

cd -- "$CHECKOUT"
"${COMPOSE[@]}" --non-interactive -- build db
"${COMPOSE[@]}" --non-interactive -- up -d --wait --no-build --pull never db

if [[ $# -gt 0 ]]; then
    uv run pytest "$@"
else
    uv run pytest -m "integration and not slow and not live" tests
fi
