FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/shared-validation/package.json ./packages/shared-validation/
COPY apps/backend/package.json ./apps/backend/
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS builder
COPY packages ./packages
COPY apps/backend ./apps/backend
RUN pnpm --filter @suma-kaugsai/shared-types build \
  && pnpm --filter @suma-kaugsai/shared-validation build \
  && pnpm --filter @suma-kaugsai/backend prisma:generate \
  && pnpm --filter @suma-kaugsai/backend build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --from=builder /app/apps/backend/prisma ./apps/backend/prisma
COPY --from=builder /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=builder /app/apps/backend/node_modules ./apps/backend/node_modules
RUN mkdir -p /app/storage/private && chown -R appuser:appgroup /app/storage
USER appuser
WORKDIR /app/apps/backend
EXPOSE 4000
CMD ["node", "dist/main.js"]
