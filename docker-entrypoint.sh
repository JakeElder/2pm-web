#!/usr/bin/env bash
set -euo pipefail

args=(
  --bun
  --preload ./src/instrument.ts
  --preload ./dist/internal-email-events.js
  node_modules/.bin/waku
  start
)

if [[ ${BUN_CPU_PROFILE:-false} != true ]]; then
  exec bun "${args[@]}"
fi

profile_dir=${BUN_CPU_PROFILE_DIR:-/tmp}
profile_name=${BUN_CPU_PROFILE_NAME:-2pm-web.cpuprofile}
mkdir -p "$profile_dir"
export BUN_OPTIONS="${BUN_OPTIONS:+$BUN_OPTIONS }--cpu-prof --cpu-prof-dir=$profile_dir --cpu-prof-name=$profile_name"

bun "${args[@]}" &
child=$!
trap 'kill -TERM "$child" 2>/dev/null || true' TERM INT

set +e
wait "$child"
status=$?
set -e
printf 'CPU profile ready at %s/%s (server exit %s)\n' "$profile_dir" "$profile_name" "$status"
exec sleep infinity
