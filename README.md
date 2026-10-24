# 2pm-web

2pm web app (waku + bun).

CI: Gitea Actions on a self-hosted host-mode runner builds + pushes the
image to the gitea OCI registry and bumps the chart tag. CD: Argo CD (k3s,
ovh-sg-1) syncs the chart from this repo - pull model, CI never touches
the cluster (the release push fires a gitea webhook; argo refreshes +
auto-syncs).

## Config

Env-only (envalid, src/lib/config.ts). Required in every environment:
`PG_DSN`, `COOKIE_SECURE`, `MAILER_URL`, `MAILER_TOKEN`, `TELLER_URL`,
`SCTK_VERIFY_ROOT_JSON_URL`, `SCTK_VERIFY_GITHUB_PAT`,
`X_2PM_SU_TOKEN`, `X_2PM_PRIVATE_KEY_B64`. `LOG_LEVEL` defaults to info. Dev:
`set -a; source <(pass show env/2pm-web/dev); set +a; bun run dev`.
`NPM_READ_TOKEN` (gitea npm read) is needed at install time for the private
`@infra` scope (bunfig.toml).

## Logging

pino JSON to stdout, one line per request (method, path, status, ms, su) -
`/healthz` is skipped. Headers are never logged. Level via `LOG_LEVEL`
(default info). Dev pretty: `bun run dev | bunx pino-pretty`.
