# ---------- зависимости ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- сборка ----------
FROM node:22-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------- рантайм ----------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    AUVD_DATA_DIR=/app/data-runtime

RUN addgroup -S nodejs -g 1001 && adduser -S nextjs -u 1001

# Standalone-сервер Next.js
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Встроенные справочники (seed, база знаний, глоссарий, шпаргалка).
# Это НЕ изменяемые данные — они лежат в /app/data и доступны только для чтения.
COPY --from=builder --chown=nextjs:nodejs /app/data ./data

# Постоянный каталог для db.json и загруженных файлов (сюда монтируется том)
RUN mkdir -p /app/data-runtime && chown nextjs:nodejs /app/data-runtime

USER nextjs
EXPOSE 3000
VOLUME ["/app/data-runtime"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
