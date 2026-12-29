#!/bin/sh
set -eu
node dist/main.js &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in $(seq 1 45); do
  if node scripts/probe.cjs >/dev/null 2>&1; then npm test; exit 0; fi
  sleep 1
done
echo 'HTTPS did not become ready' >&2
exit 1
