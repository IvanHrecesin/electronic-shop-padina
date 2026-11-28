# --- build ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace backend --include-workspace-root
COPY prisma prisma
COPY backend backend
RUN npx prisma generate && npm run build -w backend && npm prune --omit=dev --workspace backend --include-workspace-root

# --- runtime ---
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S padina && adduser -S padina -G padina
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/prisma prisma
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/backend/package.json backend/
RUN mkdir -p backend/uploads && chown -R padina:padina backend/uploads
USER padina
WORKDIR /app/backend
EXPOSE 4000
CMD ["node", "dist/main.js"]
