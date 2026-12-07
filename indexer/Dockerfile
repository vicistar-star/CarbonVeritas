FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY indexer/package.json ./indexer/
COPY api/prisma ./api/prisma
RUN npm ci --workspace=@carbonveritas/indexer --include-workspace-root=false
RUN npx prisma generate --schema api/prisma/schema.prisma

COPY indexer/tsconfig.json ./indexer/
COPY indexer/src ./indexer/src
RUN npm run build --workspace=@carbonveritas/indexer

FROM node:20-alpine AS runner
WORKDIR /app

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/indexer/dist ./indexer/dist
COPY --from=builder /app/indexer/package.json ./indexer/package.json

WORKDIR /app/indexer
ENV NODE_ENV=production
ENV INDEXER_PORT=3001

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health || exit 1

CMD ["node", "dist/main.mjs"]
