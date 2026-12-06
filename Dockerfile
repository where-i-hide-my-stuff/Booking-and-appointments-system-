# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app

# ---- dependencies (cached until package files change) ----
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---- build the Next.js standalone server ----
FROM deps AS builder
COPY . .
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
# Placeholder values: the app reads real ones at runtime, never at build time.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build \
    SESSION_SECRET=build-time-placeholder-build-time-placeholder
RUN npm run build

# ---- one-off tools: migrations and demo seed (needs dev dependencies) ----
FROM deps AS tools
COPY . .
CMD ["npm", "run", "db:migrate"]

# ---- minimal runtime image ----
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
CMD ["node", "server.js"]
