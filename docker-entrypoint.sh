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
  --preload ./src/profile-inspector.ts \
  "${server_args[@]}" &
child=$!
trap 'kill -TERM "$child" 2>/dev/null || true' TERM INT

set +e
wait "$child"
status=$?
set -e
if [[ -s $profile_dir/$profile_name ]]; then
  printf 'CPU profile ready at %s/%s (server exit %s)\n' "$profile_dir" "$profile_name" "$status"
else
  printf 'CPU profile missing at %s/%s (server exit %s)\n' "$profile_dir" "$profile_name" "$status" >&2
fi
# Keep the container alive after a profiled server exits so its CPU profile can be collected.
exec sleep infinity
