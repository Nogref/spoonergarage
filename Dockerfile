# Spooner Garage — Home Assistant App image.
# Built by .github/workflows/app-image.yml and pulled by the Supervisor
# (see spooner_garage/config.yaml → image).

# ---- Base ----
FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# ---- Dependencies ----
FROM base AS deps
COPY package.json package-lock.json ./
# Prisma's postinstall (`prisma generate`) needs the schema present during install.
COPY prisma ./prisma
RUN npm ci

# ---- Build ----
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build with a placeholder basePath; server.js swaps in the real ingress path at start-up.
ENV SG_BASE_PATH=/__sg_base_path_placeholder__ \
    NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate \
  && npm run build \
  && mv .next .next-template \
  && rm -rf .next-template/cache \
  && npm prune --omit=dev
# Stamp the bundled integration so the App can tell when /config needs updating.
RUN find integration/custom_components/spooner_garage -type f ! -name '.sg_build' ! -path '*/__pycache__/*' -print0 \
      | sort -z | xargs -0 sha256sum | sha256sum | cut -c1-16 \
      > integration/custom_components/spooner_garage/.sg_build

# ---- Runner ----
FROM base AS runner
ARG BUILD_VERSION=dev
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    DATABASE_URL=file:/data/spooner.db \
    UPLOAD_DIR=/data/uploads \
    SG_VERSION=${BUILD_VERSION}
RUN apk add --no-cache tzdata unzip
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next-template ./.next-template
COPY --from=build /app/public ./public
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/package.json /app/next.config.js /app/server.js ./
COPY --from=build /app/integration/custom_components/spooner_garage ./integration/spooner_garage
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

LABEL org.opencontainers.image.title="Spooner Garage" \
      org.opencontainers.image.description="Vehicle maintenance & service logs — Home Assistant App" \
      org.opencontainers.image.source="https://github.com/Nogref/spoonergarage" \
      org.opencontainers.image.version="${BUILD_VERSION}"

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
