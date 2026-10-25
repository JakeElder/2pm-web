FROM oven/bun:1.4.3 AS build
ARG TELLER_URL=ci
ARG SCTK_VERIFY_ROOT_JSON_URL=ci
ARG SCTK_VERIFY_GITHUB_PAT=ci
ARG X_2PM_SU_TOKEN=ci
ARG X_2PM_PRIVATE_KEY_B64=ci
WORKDIR /src
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
RUN bun run build

FROM oven/bun:1.4.3-slim
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY --from=build /src/dist ./dist
COPY src/instrument.ts ./src/instrument.ts
COPY src/lib/config.ts ./src/lib/config.ts
USER bun
EXPOSE 8080
ENV NODE_ENV=production PORT=8080
CMD ["bun", "run", "start"]
