FROM node:24-slim AS ui
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY ui/package.json ui/
COPY apps/desktop/package.json apps/desktop/
RUN pnpm install --frozen-lockfile --filter ui
COPY ui ui
COPY agents agents
RUN pnpm --filter ui build

FROM rust:1-slim AS server
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
COPY --from=ui /app/ui/dist ui/dist
RUN cargo build --release --locked -p screenmapper-server

FROM debian:stable-slim
LABEL org.opencontainers.image.source=https://github.com/lameen-k/screen-mapper org.opencontainers.image.licenses=MIT
RUN useradd --uid 10001 --user-group app && mkdir /data && chown app:app /data
COPY --from=server /app/target/release/screen-mapper /usr/local/bin/screen-mapper
USER app
ENV SCREEN_MAPPER_HOST=0.0.0.0 SCREEN_MAPPER_DATA=/data SCREEN_MAPPER_IMAGE=ghcr.io/lameen-k/screen-mapper
VOLUME /data
EXPOSE 4747
CMD ["screen-mapper"]
