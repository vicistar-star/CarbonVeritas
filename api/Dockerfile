FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY api/package.json ./api/
COPY api/prisma ./api/prisma
RUN npm ci --workspace=@carbonveritas/api --include-workspace-root=false
RUN npx prisma generate --schema api/prisma/schema.prisma

COPY api/tsconfig.json api/nest-cli.json ./api/
COPY api/src ./api/src
RUN npm run build --workspace=@carbonveritas/api

FROM node:20-alpine AS runner
WORKDIR /app
RUN apk add --no-cache curl

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/api/dist ./api/dist
COPY --from=builder /app/api/prisma ./api/prisma
COPY --from=builder /app/api/package.json ./api/package.json

WORKDIR /app/api
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

CMD ["sh", "-c", "npx prisma migrate deploy --schema prisma/schema.prisma && node dist/main.js"]
