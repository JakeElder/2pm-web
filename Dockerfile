FROM oven/bun:1.4.3 AS build
ARG TELLER_URL=ci
ARG SCTK_VERIFY_ROOT_JSON_URL=ci
ARG SCTK_VERIFY_GITHUB_PAT=ci
ARG X_2PM_WEB_SU_TOKEN=ci
ARG X_2PM_WEB_PRIVATE_KEY_B64=ci
ARG COOKIE_SECURE=false
ARG MAILER_URL=ci
ARG MAIL_PRODUCER_BEARER_AUTH_TOKEN=ci
ARG PG_DSN=ci
ARG RUNTIME_CONFIG_REDIS_DSN=ci
ARG RUNTIME_CONFIG_BACKEND=file
ARG RUNTIME_CONFIG_FILE=./tmp/runtime-config.json
ARG EMAIL_EVENTS_BEARER_AUTH_TOKEN=ci
ARG OTEL_EXPORTER_OTLP_ENDPOINT=ci
ARG NPM_READ_TOKEN
WORKDIR /src
COPY package.json bun.lock bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
RUN bun run build

FROM oven/bun:1.4.3-slim
ARG NPM_READ_TOKEN
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production
COPY --from=build /src/dist ./dist
COPY src/instrument.ts ./src/instrument.ts
COPY src/lib/config.ts ./src/lib/config.ts
COPY src/lib/env.ts ./src/lib/env.ts
COPY src/lib/maintenance.ts ./src/lib/maintenance.ts
COPY src/lib/runtime-config.ts ./src/lib/runtime-config.ts
COPY src/lib/runtime-config-adapter.ts ./src/lib/runtime-config-adapter.ts
COPY src/lib/runtime-config-client.ts ./src/lib/runtime-config-client.ts
COPY src/lib/events.ts ./src/lib/events.ts
COPY src/lib/log.ts ./src/lib/log.ts
COPY src/lib/otel.ts ./src/lib/otel.ts
USER bun
EXPOSE 8080
ENV NODE_ENV=production PORT=8080
CMD ["bun", "run", "start"]
