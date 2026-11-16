# 2pm-web

Consumer web app for 2pm, built with Waku, React, Bun, drizzle, and
node-postgres. It has two product flows:

- Request a six-digit email verification code, follow delivery live, and
  verify the code. Delivery and verification results survive page refreshes.
- Claim a teller-issued pool address, verify its merkle proof against the
  pinned sctk-verify roots, and clearsign it with the service PGP key.

The app renders email templates and submits them to `infra-mail-producer`.
Producer acceptance confirms the send; optional delivery events arrive through
its `infra-mail-delivery-relay` instance. This app owns per-send state, while
suppression is producer-side. The chart owns that instance's target
configuration and independently built image tag.

## Development

Prerequisites: Bun, Docker, PostgreSQL 18, and access to the dev secrets and
private gitea npm registry.

```bash
set -a; source <(pass --dev show env/2pm-web); set +a
export CAP_SECRET=
bun install
bun run db:push
bun run dev
```

`NPM_GITEA_READ_TOKEN` from that environment authorizes `@infra` package installs.
The dev database is the local `2pm-web-postgres` Docker container; its data
directory is gitignored. Schema uses db-minted `uuidv7()` ids, hence pg18.
`db:push` is the current schema-apply path; `db:generate` and `db:migrate`
are available for the future migrations workflow.

Useful commands:

| Command                   | Purpose                                       |
| ------------------------- | --------------------------------------------- |
| `bun run dev`             | Dev servers on ports 3000 and 8081            |
| `bun run build`           | Production Waku and internal-listener bundles |
| `bun run start`           | Production servers on ports 8080 and 8081     |
| `bun run test`            | Unit and route tests (isolated per file)      |
| `bun run test:e2e`        | Headless Chromium browser flow                |
| `bun run storybook`       | UI Storybook on port 4000, without auto-open  |
| `bun run storybook:build` | Build the static Storybook                    |
| `bun run gen Name`        | Generate a UI component and its story         |
| `bun run typecheck`       | Strict TypeScript check, including tests      |
| `bun run lint`            | Braced bodies and deterministic import order  |
| `bun run format`          | Prettier over `src`, `tests`, and Storybook   |
| `bun run format:check`    | Check formatting without writing files        |
| `bun run check-env`       | Print the masked environment report           |

`check-env --strict` exits nonzero on invalid env; setting `CI` enables the
same gate when the command is invoked.

## Application shape

Dumb presentational components live in `src/components/ui`, with co-located
CSS Modules and Storybook stories. Server components belong in
`src/components/server`; hooks and client-side application behavior belong in
`src/components/client`. Storybook discovers stories only in the UI directory.

Waku serves pages from `src/pages` and raw `Request` handlers from
`src/pages/_api`. Route paths strip the first `_api` segment:

| Surface                        | Contract                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `POST /email-addresses`        | Verify Cap and per-IP rate limit, create a send, and return 202 on producer acceptance |
| `POST /email-addresses/verify` | Check the session's latest six-digit code with an atomic attempt limit                 |
| `POST /api/rx-claims`          | Verify Cap and per-IP rate limit, then return a fresh verified, signed Teller claim    |
| `POST /api/hearts`             | Idempotently give or take the session's footer heart behind a per-IP rate limit        |
| `POST :8081/api/email-events`  | ClusterIP-only, bearer-authenticated delivery webhook; 204 for applied or stale        |
| `GET /api/email-events`        | Session-scoped SSE stream of the latest verification send                              |
| `GET /api/runtime-config`      | Public runtime-config snapshots and changes over SSE                                   |
| `GET /api/stream-slot`         | Verify Cap, then return the least-loaded live relay origin with headroom, or 503       |
| `GET /api/video-slot`          | Least-loaded mesh-only MediaMTX origin with session and bandwidth headroom             |
| `GET /api/stream-connections`  | Public live fleet audience over SSE as `{"value":N}` frames                            |
| `GET /claim`                   | SU-only verified and signed address claim                                              |
| `GET /healthz`                 | Probe-only health response                                                             |

`VideoPage` is an unmounted server component for mesh-only MediaMTX browser
checks; the app exposes no `/loop` route. When mounted, its client player
fetches `/api/video-slot` and embeds the returned node's muted, fullscreen
player. It requires `INFRA_KV_DSN`, live video-relay heartbeats, and a browser
that can route to the selected mesh address.

The webhook POST runs on a separate same-process listener with no public
HTTPRoute. Its post-commit Valkey publication drives the public SSE stream.

Responses are terse text or empty bodies. Client-safe failure messages come
from the error registry; internal details stay in telemetry.

Each SSE route is one concern: its own frame contract, cadence, access
posture, and failure isolation. Streams are not multiplexed onto a shared
endpoint - visitors are on h2 so the extra connections cost nothing, and
mixing values of different sensitivity onto one stream couples their
lifecycle and authorization for no gain.

The numbered hono middleware chain is `00-log -> 01-su -> 02-gate ->
02-maintenance -> 03-session -> 04-locale`. The gate is intentionally open pre-launch;
`/claim` checks SU itself. Maintenance mode returns `503` with `Retry-After:
60` and body `maintenance` before session creation. `/healthz` and the public
runtime-config stream stay open, and the separate internal email-events
listener remains available. Pages
that depend on middleware or auth use `render: "dynamic"`
because static assets bypass middleware. `_api` handlers receive a raw
Request rather than the hono context, so they resolve sessions from the
cookie when required. `/api/rx-claims` skips session work entirely and owns a
`withServerBoundary` span. The home page streams its shell with a disabled
email collector as the Suspense fallback; email hydration runs inside the
boundary and a snapshot failure leaves the collector usable in its idle state.
The footer heart streams the same way: a disabled fallback renders first,
the session snapshot resolves inside the boundary, and a snapshot failure
leaves the heart clickable against the authoritative total on click.

### Sessions

Page middleware propagates a well-formed presented cookie and the detected
locale without session database work. Email submission, verification, SSE,
the explicit locale mutation, and the footer heart own durable session
creation. Cookie resolution is a single decision
table: absent/malformed -> mint; unknown uuid -> adopt; live -> reuse;
expired -> mint. Expired ids are never resurrected, adopt races are safe,
and a database outage never silently mints a replacement. Cookies are
HttpOnly, SameSite=Lax, and Secure in production. Endpoints append a newly
resolved cookie to the final response before returning its body or stream,
including error responses after the session became durable. Probes and
webhooks mint none.

### Localization

The home page supports English and Thai. First visits negotiate
`Accept-Language`, including regional tags, with English as the fallback. New
sessions persist the detected locale in `sessions.locale` for future localized
email, but detection alone writes no locale cookie. The footer language link
sends an explicit `?lang=en` or `?lang=th` selection; locale middleware
ensures the durable session, stores that choice in its row and a first-party
`2pm_locale` cookie, then redirects with 303 to the clean URL. Any new session
cookie accompanies the redirect. The explicit cookie takes precedence over
browser preferences on later requests.

`src/lib/i18n/messages/{en,th}.json` holds the interface catalogs. The locale
middleware isolates request state with `AsyncLocalStorage`; the server page
passes the selected serializable catalog to the client email collector. Submit,
sent, delivered, and verified copy is localized without a client-side i18n
runtime.

### Email send lifecycle

Cap protects `POST /email-addresses`, `POST /api/rx-claims`, and
`GET /api/stream-slot`. The browser solves programmatically only when making
a protected request; no prefetched or replacement tokens are retained. Tokens
are single-use and are never reused across email, claim, and stream calls.
Email and claim requests carry
`capToken` in JSON, while stream admission carries it in `X-Cap-Token`. The
email form schema remains email-only, and claim and stream requests have no
other inputs. The public Cap endpoint is passed from the server page, and both
WASM assets load from that same Cap origin rather than jsDelivr. The site secret
and internal verification URL remain server-only.

The route verifies the token before address, email, or producer work. Missing,
malformed, invalid, expired, and replayed tokens return 400 and emit
`email.submission.rejected` with `{ reason: "cap_invalid" }`. Provider
failures fail closed with `CAP_VERIFY_FAILED`, a client-safe 502, and
`abuse.protection.failed`.

Per-IP rate limiting uses fixed-window Valkey transactions (`INCRBY`,
conditional `PEXPIRE`, and `PTTL`), so limits are shared across replicas
without Lua scripting. Email submission allows ten requests
per ten minutes; claims and heart clicks allow ten per minute. Each operation
has a public runtime-config key with `mode`, `points`, `durationSeconds`, and
`blockDurationSeconds`. Modes are `off`, `dry-run`, and `live`; changes apply
without a restart. Local `runtime.config.json` disables all three limiters.
Limits return 429 with `Retry-After`. The limiter uses the right-most
`X-Forwarded-For` entry, appended by the single trusted edge proxy, rather
than earlier client-supplied entries. It fails open when that entry is absent
or invalid, or when Valkey fails, so these remain abuse-grade throttles rather
than secure quotas. Failures emit `abuse.protection.failed`. Protection never
applies to page loads, code checks, or SSE. Both email POST handlers create or
resolve their durable session after these checks.

`Verification.requestCode` locks the session to serialize requests and
enforces a 60-second cooldown between nonfailed sends. It then upserts the
address, inserts one send, stores only a sha-256 of the code, and submits the
rendered email after releasing the transaction with correlation tag
`2pm-web:verification:<emailId>`. The four-table model separates
sessions, address identity, sends, and verification mechanics. Send states
are `submitted`, `sending`, `sent`, `delivered`, and `failed`, forward-only
by rank. Producer acceptance sets `sent_to_producer_at`; the relay's `sent`
webhook sets `delivered_at` and advances the app to `delivered`. `sent` needs
no webhook and remains non-terminal so optional delivery confirmation can
arrive. `delivered` and `failed` are final.

Every applied transition commits in one autocommit statement, then publishes
`{ sessionKey, emailId, state }` to the Valkey channel `2pm-web:email-status`
after the commit. SSE subscribes before its snapshot and buffers notifications
during hydration. The stream boundary routes with an
HMAC of the session ID rather than the bearer ID itself. Streams deduplicate by
rank, close on terminal states, and reconcile against PostgreSQL on a slow
jittered timer (`EMAIL_EVENTS_RECONCILE_INTERVAL_MS`, target 20s),
and heartbeat while idle. Each session may hold three streams per process; more
receive 429. The submission response
waits at least one second without delaying the producer-accepted transition;
the browser then shows the OTP input for both `sent` and `delivered`.

`Verification.checkCode` locks the session's latest verification row. A valid,
live code atomically consumes the verification and marks its address verified;
other attempts increment `attempts`. The tenth failed attempt returns `locked`,
and later guesses are rejected without another write. A correct code still
succeeds on the final available attempt. Requesting a new code uses the normal
Cap and rate-limited submission path and starts a fresh attempt count.
Premature resends return 429 with `Retry-After`; failed sends permit an
immediate retry. Hydration derives the remaining cooldown from the latest
send's `createdAt`, so reloads cannot bypass it. Snapshots restore `locked`
and `valid`, while a nonterminal `incorrect` result returns to `idle` on
reload. `checking` exists only while the browser's verification request runs.

### Address claims

The index page claims only when the user selects `get btc rx`, after the Cap
proof is solved (immediately when Cap is disabled). The address can be copied,
shown as a QR, or expanded as complete JSON in a `pre`. `POST /api/rx-claims`
is per-request rather than session-backed; it POSTs to Teller and returns the
verified signed `{script, proof, addr, sig}` response.

`Teller.claimSigned` keeps fetch -> verify -> sign in one place. External
responses are TypeBox-decoded, the script derives from the address itself,
and the proof must land on a pinned root. Failed root fetches are evicted;
failed verification retries once with fresh roots. An unverifiable claim
is never signed.

## Library conventions

- `src/lib` uses stateless classes as static-only namespaces. Database
  handles are injected as the first argument so tests and transactions use
  the same shape; there is no DI container.
- TypeBox validates external input at the boundary. Request bodies, webhook
  payloads, teller responses, and roots are not trusted by shape alone.
- Mail producer, Teller, and pinned-root fetches use ten-second timeouts;
  Cap verification uses five seconds.
- `deepmerge` stays on upstream 4.3.1 without a local patch. CVE-2026-93753
  was rejected after dispute; GHSA-gcqx-w48m-w2h4 remains an active low audit
  item. The email-template path does not merge attacker-controlled config.
- `createRequire` is deliberate for pg and pino so otel patches the real CJS
  modules, and for the template render stack to escape Vite's RSC export
  conditions. Do not replace these seams with static imports casually.
- Registry modules own cross-cutting contracts. Add events, error codes,
  and env keys there rather than creating parallel conventions at call
  sites.

## Config

`src/lib/env.ts` is the single declaration site. `SPEC` combines envalid
validators with per-key maskers; runtime validation and display therefore
cannot drift apart. `src/lib/config.ts` performs fail-fast validation.

Required in every environment:

- `PG_DSN`
- `APP_VALKEY_DSN`
- `COOKIE_SECURE`
- `TELLER_URL`
- `STREAM_URL`
- `SCTK_VERIFY_ROOT_JSON_URL`
- `SCTK_VERIFY_GITHUB_PAT`
- `MAIL_PRODUCER_URL`
- `MAIL_PRODUCER_BEARER_AUTH_TOKEN`
- `EMAIL_EVENTS_BEARER_AUTH_TOKEN`
- `SU_AUTH_TOKEN`
- `PGP_CLEARSIGN_PRIVATE_KEY_B64`
- `OTEL_EXPORTER_OTLP_ENDPOINT`

Cap is enabled by a non-empty `CAP_SECRET`. When enabled, these settings are
also required:

| Key                  | Purpose                                         |
| -------------------- | ----------------------------------------------- |
| `CAP_API_ENDPOINT`   | Public browser endpoint, including the site key |
| `CAP_SITEVERIFY_URL` | Cluster-internal verification endpoint          |
| `CAP_SECRET`         | Site secret used only by the server verifier    |

Local development and stage E2E can leave `CAP_SECRET` unset or empty to skip
both browser solving and server verification without defining the endpoint
settings. A deployment with a non-empty secret must provide all three settings.

Optional, with defaults:

| Key                                  | Default                    |
| ------------------------------------ | -------------------------- |
| `CAP_SECRET`                         | empty, protection disabled |
| `ABUSE_PROTECTION_LOG_LEVEL`         | `none`                     |
| `LOG_LEVEL`                          | `info`                     |
| `PORT`                               | `3000`                     |
| `WAKU_ALLOWED_HOSTS`                 | empty                      |
| `OTEL_ENABLED`                       | `false`                    |
| `OTEL_SERVICE_NAME`                  | `2pm-web`                  |
| `OTEL_RESOURCE_ATTRIBUTES`           | empty                      |
| `OTEL_BAGGAGE_EGRESS_HOSTS`          | empty                      |
| `APP_POOL_MAX`                       | `5`                        |
| `APP_POOL_CONNECTION_TIMEOUT_MS`     | `5000`                     |
| `APP_POOL_IDLE_TIMEOUT_MS`           | `10000`                    |
| `EMAIL_EVENTS_RECONCILE_INTERVAL_MS` | `20000`                    |
| `EMAIL_RESEND_COOLDOWN_MS`           | `60000`                    |
| `RUNTIME_CONFIG_BACKEND`             | `file`                     |
| `RUNTIME_CONFIG_FILE`                | `./runtime.config.json`    |
| `RUNTIME_CONFIG_VALKEY_DSN`          | empty                      |
| `RUNTIME_CONFIG_NAMESPACE`           | `2pm-web`                  |
| `INFRA_KV_DSN`                       | empty, state hidden        |

Application, session, and mail queries share `appDb`. Pool acquisition spans
carry `db.pool` and `db.operation`; `x_2pm.pool.*` gauges report total, idle,
waiting, and maximum connections.

`RUNTIME_CONFIG_VALKEY_DSN` and `RUNTIME_CONFIG_NAMESPACE` are required only
when the backend is `valkey`. Local development defaults to a JSON file;
editing it updates the app without Valkey. Production uses the read-only
`2pm-web` Valkey identity. Startup fails if initial hydration fails; later
backend failures retain the last known good values.

`APP_VALKEY_DSN` is the app-owned Valkey connection used for the hit counter
(key `2pm-web:hit-count`, batched `INCRBY`), rate-limit counters, and email
status pub/sub (channel `2pm-web:email-status`). It targets the chart's in-cluster service;
local development needs a local Valkey (for example
`docker run -p 6379:6379 valkey/valkey`). The single-replica Valkey runs on a
PVC bound to one node: losing that node loses persisted keys, so the hit
counter approximates from zero and email state remains authoritative in
PostgreSQL (streams recover through the safety reconciliation).

Server components use `runtimeConfig.get()` for the complete typed snapshot or
`get(key)` for one value. The public registry contains `maintenance-mode` and
`rate-limit.email-addresses.request-code`, `rate-limit.api.rx-claims`, and
`rate-limit.hearts.click`. Public values flow through `RuntimeConfigProvider` to
client components using the same
keyed or full-snapshot `useRuntimeConfig` API. `/api/runtime-config` watches every
registered key and sends complete snapshots; its exemption from maintenance
responses lets clients observe recovery. See `@infra/kv/runtime-config` for the
storage, notification, and React contracts.

Stream fleet state rides the same infra-kv instance outside the config
registry. `lib/stream-fleet` owns the direct reader/subscriber clients,
five-second reconciliation, heartbeat validation, and origin allowlisting.
The identity-only `infra-kv:stream-relay:fleet` map joins per-node
`connections:<id>` heartbeats containing `connections`, `audience`, and
`limit`. Missing or invalid heartbeats are ineligible; selection uses total
connections against the positive limit, while `/api/stream-connections`
sums audience across every live relay, including full relays. Browser-safe
origins are HTTPS `sN.stream.stage.2pm.io` names only. `STREAM_URL` is the
SSR fallback when no live slot is available.

Invalid env renders a masked table and exits before the server starts.
`bun run check-env` prints the same report on demand, and every boot logs
it. DSN passwords are replaced with `****`; tokens show only `[set, N
chars]`. Filled squares mark explicit values and empty squares mark
defaults. `OTEL_RESOURCE_ATTRIBUTES` is consumed by the otel SDK, not app
code; it appears here so its value and provenance are visible.

Only secret-bearing values belong in the `web-env` Secret, including
`CAP_SECRET` and credentialed URLs. Plain config lives in chart values. The
deployment uses one `secretKeyRef` per required key instead of `envFrom`,
making the env contract and any missing key visible in the manifest.
`CAP_SECRET` is an optional pod secret; an absent or empty value disables Cap,
while endpoint settings remain mandatory when its secret is present. Infra may
still require and store the credential in `web-env`; the Deployment's
individual secret references, not Secret membership, determine enablement.

The stage HTTPRoute applies a 1 MiB request-body cap and security headers.
CSP is report-only while Waku streams inline bootstrap and RSC scripts. Web
and Storybook pods run as UID/GID 1000 with no service-account token, no
privilege escalation, dropped capabilities, and read-only root filesystems;
only their runtime temporary directories are writable.

## Logging and events

One logical record has two destinations: human-readable pino-pretty on
stdout, and a structured OTLP record with source severity and active trace
context. pino loads through `createRequire` and initializes lazily so the
preloaded SDK can patch it before first use.

Operational lines use `Logger.debug/info/warn/error`; request lines are
debug-level, skip `/healthz`, and never include headers.
`ABUSE_PROTECTION_LOG_LEVEL=debug` independently enables
`abuse.protection.evaluated` for allowed and dry-run Cap and rate-limit
evaluations, even when `LOG_LEVEL=info`. The default `none` suppresses only
these routine records. Failures always remain visible: rate-limit fail-open is
a warning and Cap fail-closed is an error. Rate-limit diagnostics include the
operation, policy, remaining points, and reset delay, never the client IP.

Named occurrences use the registry instead:

```ts
Logger.event("email.submission.accepted", { emailId });
```

`src/lib/events.ts` defines each event's level, message, and exact payload.
Names are low-cardinality dot-separated snake_case:
`domain.entity.action-or-outcome`, with one meaning and schema per name.
Span names are separate operation labels, for example
`email-addresses.request-code`.

Default payloads carry opaque handles and operational facts only. Addresses,
message contents, codes, tokens, and keys stay out of telemetry unless the
disposable-data diagnostic mode below is explicitly enabled. Correlate an
`emailId` with its address through the access-controlled database. New payload
fields receive the same PII review as new names.

## Failure handling

`src/lib/errors.ts` is the registry of known failure modes. Each `ErrorCode`
defines its event, HTTP status, client-safe message, and exact non-secret
context. `AppError` is one generic class, not a hierarchy of subclasses;
its code is the discriminator and its message is the machine-readable code.

Adapters translate technical failures and do not log them. Database errors
carry an operation and error class, never SQL or parameter values.
`src/lib/failure.ts` owns the boundary:

- `withFailureBoundary` opens a span, records the exception, sets `ERROR`,
  and emits one event inside that span.
- `failureResponse` returns the registered status and client message.
- `logFailure` covers non-HTTP boundaries such as the claim page.
- Unknown failures emit `server.request.failed` and return a generic 500.

One failure has one owner and one event, not a log at every layer. If a
compensation also fails, the original error remains primary and carries
`compensationCause` as secondary context.

## Tracing and runtime recovery

`src/instrument.ts` preloads the SDK, context manager, and W3C propagator
before Waku loads app modules. With `OTEL_ENABLED=true`, traces, logs, and
metrics ship over OTLP/HTTP. `src/lib/otel.ts` wraps native Bun fetch for
CLIENT spans and `traceparent` injection; pg uses `requireParentSpan` so
background queries stay out of request traces.

`OTEL_PG_ENHANCED_REPORTING=true` attaches SQL parameters and results to pg
spans; enable it only with disposable test data.
`OTEL_PG_IGNORE_CONNECT_SPANS=true` omits pool-connect spans while retaining
query spans and pool metrics. `OTEL_PG_SQL_COMMENTER=true`
adds W3C trace context as SQL comments, correlating query spans with
`pg_stat_activity` query text without another database round trip. The pg
instrumentation skips queries that already contain comment delimiters.

For an opt-in CPU profile, set `BUN_CPU_PROFILE=true`. The profile-only preload
uses `node:inspector` to run `Profiler.enable` and `Profiler.start`. Send SIGINT
to the Bun process to run `Profiler.stop` and write
`/tmp/2pm-web.cpuprofile`; the server keeps running and remains ready. Copy the
artifact after the `cpu_profile.ready` log:

```sh
kubectl exec "$POD" -- cat /tmp/2pm-web.cpuprofile > 2pm-web.cpuprofile
```

Without `BUN_CPU_PROFILE`, the entrypoint directly execs Bun and profiling adds
no supervisor or overhead. `BUN_CPU_PROFILE_DIR` and `BUN_CPU_PROFILE_NAME`
override the artifact path. The inspector preload is not loaded during normal
startup.

Build the diagnostic image with `--build-arg BUILD_SOURCEMAPS=true` to emit
Waku client/server source maps. The default is false, so normal images do not
publish those maps. Server maps include the original `src/` sources and
`sourcesContent`; Waku may warn that a plugin's generated transform has an
imprecise map. The internal email-event preload always has a small linked map.

`GET /api/stream` carries stream-pressure metrics (`src/lib/stream-metrics.ts`):
an active gauge, starts/outcomes/bytes counters, and ttfb/duration sum/count
pairs over the pull-driven relay, which counts bytes without buffering audio.
`x_2pm.event_loop.delay_ms` reports mean, p99, and max event-loop delay since
the previous 15-second collection through its `stat` attribute. Metric
semantics, gateway allowlisting, and the OpenObserve dashboard live in infra
`docs/operations/openobserve.md` (the `x_2pm_*` families).

Resources include `service.name`, `deployment.environment.name` from
`NODE_ENV`, and `oo.stream=apps`. Detectors run host, process, then env, so
`OTEL_RESOURCE_ATTRIBUTES` wins (for example `host.name=m5.local`).

Inbound W3C baggage is extracted at the session middleware and the
`withServerBoundary` handlers, then reduced to the validated e2e entries
`e2e.suite` (a lowercase slug) and `e2e.run_id` (a UUID); arbitrary inbound
baggage never enters telemetry. Filtered baggage processors copy those two
entries onto every span and log record as attributes, so synthetic runs can
be filtered in OpenObserve by `e2e.suite` and `e2e.run_id`. Baggage egress
follows `lib/baggage-egress.ts`: only the configured producer, Teller, and
stream hosts, loopback/private networks, and `OTEL_BAGGAGE_EGRESS_HOSTS`
keep the baggage header; every other destination (Cap and GitHub)
keeps `traceparent` only.

OpenObserve renders dotted fields with underscores. A successful email
submission has the span shape `POST /email-addresses` ->
`email-addresses.request-code` -> `cap.verify` -> `http.post` for `siteverify`,
plus `rate_limit.consume` -> database and producer spans. Cap verification is
an INTERNAL span around its HTTP CLIENT call; the rate-limit consume is a
CLIENT span on the app Valkey. Rate-limit spans record policy,
result, and fail-open outcome without client IPs. Their failure events are
emitted inside the limiter span; fail-open leaves span status `UNSET`, while
Cap fail-closed sets `ERROR`. `POST /api/rx-claims` is the SERVER parent for
`api.rx-claims`, which sequences Cap, rate limiting, and `rx.claim.issue`. Outgoing
Teller and roots CLIENT spans sit under the final stage. Cap does not consume
the injected trace context; the client span is the visibility boundary. Cap
browser metrics and pod logs remain separate from application events and
traces. `email-addresses.request-code` and
`email-addresses.verify-code` are SERVER boundaries that parent directly to
the inbound request context, alongside the session middleware span.

Background resources own recovery: pool errors are logged without
crashing, and Valkey publisher/subscriber connections reconnect with
non-throwing cleanup.
Uncaught exceptions and unhandled rejections emit one fatal event, flush
the SDK, and exit nonzero.

## Tests

Unit and route tests are env-independent and database-free, using drizzle
fakes and module-boundary mocks. Cap tests cover token rejection, provider
failure, disabled development mode, response validation, secret exclusion,
and trace parentage. `mock.module` registrations are
process-global; shared factories in `tests/mocks/` provide the complete
Logger surface and a complete config fixture so any registration satisfies
every consumer, and CI runs `bun test --isolate` so each file gets a fresh
module registry regardless. The global otel
provider has one registration site; logger and process-fatal behavior uses
isolated child processes.

The Playwright E2E uses the loaded development environment and real
PostgreSQL, internal delivery listener, and SSE path. Only the external
producer is mocked. It starts isolated app and listener ports and never
reuses a development server. CI runs frozen install, tests, lint, typecheck,
and formatting in the pinned Bun image. Run `bun run format` before committing.

## Image and deployment

The app and Storybook have independent Dockerfiles, images, Deployments, and
Services. `Dockerfile.storybook` builds the static site and serves it with
Caddy's Go file server on port `4000`; the app runtime contains no Storybook
output or server. The Storybook Service exposes port `80` and has no public
HTTPRoute.

The app Dockerfile has three important sync contracts:

- Build ARG placeholders satisfy config while Waku evaluates page modules;
  they track `SPEC` and never reach the runtime image.
- The runtime preload runs from source, so its Dockerfile COPY list tracks
  `src/instrument.ts`'s import graph.
- `bunfig.toml` and `NPM_GITEA_READ_TOKEN` are present for both installs.

CI on `develop` verifies, then builds and pushes app and Storybook
`<8-char-sha>` images in parallel before committing both chart tags back to
`develop` for the Argo CD stage environment. The images exist before git can
reference them. Deployment commits use
`[skip ci]`; their push triggers Argo CD's refresh and auto-sync. CI never
mutates the cluster directly.

## Comments

TSDoc documents exported classes and members; `//` comments cover inline
notes. Doc blocks state present-tense invariants the code cannot express:
branch tables, security contracts, and why-nots, not history or signature
restating. `@param` and `@throws` appear only when they add semantics.
Detailed payload shapes and operational mechanics belong in these code
comments and the registries, not duplicated here.
