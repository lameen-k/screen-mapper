FROM node:24-slim AS ui
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.14.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY ui/package.json ui/
COPY apps/desktop/package.json apps/desktop/
RUN pnpm install --frozen-lockfile --filter ui
COPY ui ui
RUN pnpm --filter ui build

FROM rust:1-slim AS server
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
COPY --from=ui /app/ui/dist ui/dist
RUN cargo build --release --locked -p screenview-server

FROM debian:stable-slim
RUN useradd --uid 10001 --user-group app && mkdir /data && chown app:app /data
COPY --from=server /app/target/release/screen-view /usr/local/bin/screen-view
USER app
ENV SCREEN_VIEW_HOST=0.0.0.0 SCREEN_VIEW_DATA=/data
VOLUME /data
EXPOSE 4747
CMD ["screen-view"]
