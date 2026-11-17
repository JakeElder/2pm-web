FROM oven/bun:1.4.3 AS dependencies
# bunfig carries the @infra registry; the token is a build-time secret.
WORKDIR /src
COPY package.json bun.lock bunfig.toml ./
COPY patches ./patches
RUN --mount=type=cache,target=/root/.bun/install/cache \
    --mount=type=secret,id=npm_gitea_read_token,env=NPM_GITEA_READ_TOKEN \
    bun install --frozen-lockfile
COPY tsconfig.json waku.config.ts ./

FROM dependencies AS build
# waku build executes page modules and their envalid imports; placeholders
# satisfy build-time validation only and never reach the final stage.
ARG TELLER_URL=ci
ARG STREAM_URL=ci
ARG SCTK_VERIFY_ROOT_JSON_URL=ci
ARG SCTK_VERIFY_GITHUB_PAT=ci
ARG SU_AUTH_TOKEN=ci
ARG PGP_CLEARSIGN_PRIVATE_KEY_B64=ci
ARG COOKIE_SECURE=false
ARG MAIL_PRODUCER_URL=ci
ARG MAIL_PRODUCER_BEARER_AUTH_TOKEN=ci
ARG PG_DSN=ci
ARG APP_VALKEY_DSN=ci
ARG RUNTIME_CONFIG_VALKEY_DSN=ci
ARG RUNTIME_CONFIG_BACKEND=file
ARG RUNTIME_CONFIG_FILE=./runtime.config.json
ARG RUNTIME_CONFIG_NAMESPACE=2pm-web
ARG EMAIL_EVENTS_BEARER_AUTH_TOKEN=ci
ARG CAP_API_ENDPOINT=ci
ARG CAP_SITEVERIFY_URL=ci
ARG CAP_SECRET=ci
ARG OTEL_EXPORTER_OTLP_ENDPOINT=ci
ARG ASSET_BASE_URL
ARG BUILD_SOURCEMAPS=false
COPY src ./src
COPY public ./public
ENV NODE_ENV=production
RUN BUILD_SOURCEMAPS=$BUILD_SOURCEMAPS bun run build

FROM oven/bun:1.4.3-slim
ARG BUILD_VERSION=development
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY patches ./patches
RUN --mount=type=cache,target=/root/.bun/install/cache \
    --mount=type=secret,id=npm_gitea_read_token,env=NPM_GITEA_READ_TOKEN \
    bun install --frozen-lockfile --production
COPY --from=build /src/dist ./dist
# The OTel preload runs from source, outside the bundle.
COPY src/instrument.ts ./src/instrument.ts
COPY src/profile-inspector.ts ./src/profile-inspector.ts
COPY src/lib/config.ts ./src/lib/config.ts
COPY src/lib/env.ts ./src/lib/env.ts
COPY src/lib/runtime-config.ts ./src/lib/runtime-config.ts
COPY src/lib/runtime-config-changes.ts ./src/lib/runtime-config-changes.ts
COPY src/lib/runtime-config-keys.ts ./src/lib/runtime-config-keys.ts
COPY src/lib/events.ts ./src/lib/events.ts
COPY src/lib/log.ts ./src/lib/log.ts
COPY src/lib/otel.ts ./src/lib/otel.ts
COPY src/lib/db-telemetry.ts ./src/lib/db-telemetry.ts
COPY src/lib/event-loop-metrics.ts ./src/lib/event-loop-metrics.ts
COPY src/lib/baggage-egress.ts ./src/lib/baggage-egress.ts
COPY src/lib/e2e-baggage.ts ./src/lib/e2e-baggage.ts
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod 0755 /usr/local/bin/docker-entrypoint.sh
USER bun
EXPOSE 8080
ENV NODE_ENV=production PORT=8080 BUILD_VERSION=$BUILD_VERSION
CMD ["docker-entrypoint.sh"]
