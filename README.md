# 2pm-web

2pm web app (waku + bun).

CI: Gitea Actions on a self-hosted host-mode runner builds + pushes the
image to the gitea OCI registry and bumps the chart tag. CD: Argo CD (k3s,
ovh-sg-1) syncs the chart from this repo - pull model, CI never touches
the cluster (the release push fires a gitea webhook; argo refreshes +
auto-syncs).

## Config

Env-only (envalid, src/lib/config.ts). Required in every environment:

- `PG_DSN`
- `COOKIE_SECURE`
- `MAILER_URL`
- `MAILER_TOKEN`
- `EMAIL_EVENTS_TOKEN`
- `TELLER_URL`
- `SCTK_VERIFY_ROOT_JSON_URL`
- `SCTK_VERIFY_GITHUB_PAT`
- `X_2PM_WEB_SU_TOKEN`
- `X_2PM_WEB_PRIVATE_KEY_B64`
- `OTEL_EXPORTER_OTLP_ENDPOINT`

Optional (defaulted):

- `LOG_LEVEL` - info
- `LOG_PRETTY` - false
- `OTEL_ENABLED` - false (stdout-only logs, no spans)
- `OTEL_SERVICE_NAME` - `2pm-web`

Dev: `set -a; source <(pass show env/2pm-web/dev); set +a; bun run dev`.
`NPM_READ_TOKEN` (gitea npm read) is needed at install time for the private
`@infra` scope (bunfig.toml).

## Logging

pino to stdout via `Logger` (src/lib/log.ts). JSON everywhere by default;
`LOG_PRETTY=true` opts into human output (dev). Request lines (method,
path, status, ms, su) log at debug - silent at the default info level,
`LOG_LEVEL=debug` restores them. `/healthz` is skipped. Headers are never
logged. Operational failures throw `AppError` (src/lib/errors.ts): message
is a greppable `ErrorCode`, facts live in `context` (urls, statuses -
never tokens), routes spread context into the warn line.

## Tracing

OTLP/HTTP to the collector gateway, gated on `OTEL_ENABLED` (off in dev).
The SDK boots via `bun --preload ./src/instrument.ts` (dev/start scripts),
registering before vite loads any app module; `src/lib/otel.ts` holds the
no-op-until-registered tracer and `wrapFetch` (CLIENT spans for outbound
fetch - bun's fetch is a native builtin no module instrumentation can see).
pg is auto-instrumented (`PgInstrumentation`, requireParentSpan); the db
driver is node-postgres loaded via createRequire so the patch engages
(src/lib/db/index.ts). Span names: lowercase, dots for namespacing, dashes
for multi-word components (`emails.request-code`).

## Comments

TSDoc on exported classes and members; `//` line comments for inline
notes. Doc blocks state present-tense invariants the code cannot say
(branch tables, security contracts, why-nots) - never history, never
signature restating. `@param` only when it adds semantics, `@throws`
contracts where they exist, at most one `@example` per lib. Types live at
module level with a one-line doc each; class-static libs close their doc
block with the static-only-namespace note.
