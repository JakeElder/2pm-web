FROM oven/bun:1.4.3 AS dependencies
ARG NPM_READ_TOKEN
WORKDIR /src
COPY package.json bun.lock bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile
COPY tsconfig.json ./

FROM dependencies AS build
ARG TELLER_URL=ci
ARG STREAM_URL=ci
ARG SCTK_VERIFY_ROOT_JSON_URL=ci
ARG SCTK_VERIFY_GITHUB_PAT=ci
ARG X_2PM_WEB_SU_TOKEN=ci
ARG X_2PM_WEB_PRIVATE_KEY_B64=ci
ARG COOKIE_SECURE=false
ARG MAIL_PRODUCER_URL=ci
ARG MAIL_PRODUCER_BEARER_AUTH_TOKEN=ci
ARG PG_DSN=ci
ARG RUNTIME_CONFIG_VALKEY_DSN=ci
ARG RUNTIME_CONFIG_BACKEND=file
ARG RUNTIME_CONFIG_FILE=./runtime.config.json
ARG RUNTIME_CONFIG_NAMESPACE=2pm-web
ARG EMAIL_EVENTS_BEARER_AUTH_TOKEN=ci
ARG EMAIL_CAP_ENABLED=true
ARG CAP_API_ENDPOINT=ci
ARG CAP_SITEVERIFY_URL=ci
ARG CAP_SECRET=ci
ARG OTEL_EXPORTER_OTLP_ENDPOINT=ci
COPY src ./src
RUN bun run build

FROM dependencies AS storybook-build
COPY .storybook ./.storybook
COPY src ./src
RUN bun run storybook:build

FROM oven/bun:1.4.3-slim
ARG NPM_READ_TOKEN
ARG BUILD_VERSION=development
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production
COPY --from=build /src/dist ./dist
COPY --from=storybook-build /src/storybook-static ./storybook-static
COPY src/storybook-server.ts ./src/storybook-server.ts
COPY src/instrument.ts ./src/instrument.ts
COPY src/lib/config.ts ./src/lib/config.ts
COPY src/lib/env.ts ./src/lib/env.ts
COPY src/lib/runtime-config.ts ./src/lib/runtime-config.ts
COPY src/lib/runtime-config-changes.ts ./src/lib/runtime-config-changes.ts
COPY src/lib/runtime-config-keys.ts ./src/lib/runtime-config-keys.ts
COPY src/lib/events.ts ./src/lib/events.ts
COPY src/lib/log.ts ./src/lib/log.ts
COPY src/lib/otel.ts ./src/lib/otel.ts
USER bun
EXPOSE 8080 4000
ENV NODE_ENV=production PORT=8080 BUILD_VERSION=$BUILD_VERSION
CMD ["bun", "run", "start"]
