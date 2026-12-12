FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/shared-validation/package.json ./packages/shared-validation/
COPY apps/frontend/package.json ./apps/frontend/
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS builder
ARG NEXT_PUBLIC_API_URL=http://localhost/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY packages ./packages
COPY apps/frontend ./apps/frontend
RUN pnpm --filter @suma-kaugsai/shared-types build \
  && pnpm --filter @suma-kaugsai/shared-validation build \
  && pnpm --filter @suma-kaugsai/frontend build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=builder /app/apps/frontend/.next/standalone ./
COPY --from=builder /app/apps/frontend/.next/static ./apps/frontend/.next/static
USER appuser
EXPOSE 3000
CMD ["node", "apps/frontend/server.js"]
