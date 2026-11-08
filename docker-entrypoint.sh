#!/usr/bin/env bash
set -euo pipefail

server_args=(
  --preload ./src/instrument.ts
  --preload ./dist/internal-email-events.js
  node_modules/.bin/waku
  start
)

if [[ ${BUN_CPU_PROFILE:-false} != true ]]; then
  exec bun --bun "${server_args[@]}"
fi

profile_dir=${BUN_CPU_PROFILE_DIR:-/tmp}
profile_name=${BUN_CPU_PROFILE_NAME:-2pm-web.cpuprofile}
mkdir -p "$profile_dir"

bun --bun \
  --cpu-prof \
  --cpu-prof-dir="$profile_dir" \
  --cpu-prof-name="$profile_name" \
  --preload ./src/profile-shutdown.ts \
  "${server_args[@]}" &
child=$!
trap 'kill -TERM "$child" 2>/dev/null || true' TERM INT

timer=
if [[ ${BUN_CPU_PROFILE_SECONDS:-} =~ ^[1-9][0-9]*$ ]]; then
  (
    sleep "$BUN_CPU_PROFILE_SECONDS"
    kill -TERM "$child" 2>/dev/null || true
  ) &
  timer=$!
fi

set +e
wait "$child"
status=$?
set -e
if [[ -n $timer ]]; then
  kill "$timer" 2>/dev/null || true
fi
if [[ -s $profile_dir/$profile_name ]]; then
  printf 'CPU profile ready at %s/%s (server exit %s)\n' "$profile_dir" "$profile_name" "$status"
else
  printf 'CPU profile missing at %s/%s (server exit %s)\n' "$profile_dir" "$profile_name" "$status" >&2
fi
exec sleep infinity
