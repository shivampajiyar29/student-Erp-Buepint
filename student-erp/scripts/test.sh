#!/bin/sh
set -eu
test -f .env || sh scripts/setup.sh
project="vidya-check-$(openssl rand -hex 8)"
check_compose(){
  docker compose -p "$project" -f compose.yaml -f compose.test.yaml "$@"
}
trap 'check_compose down --volumes --remove-orphans' EXIT
check_compose build portal
check_compose run --rm --no-TTY portal
