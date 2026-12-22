FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

FROM build AS verify
COPY server ./server
RUN npm test -- --maxWorkers=2 && npm run test:server

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY server ./server
COPY scripts/data.mjs ./scripts/data.mjs
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
ENV HOST=0.0.0.0 PORT=3001 DATA_DIR=/app/data NODE_ENV=production
EXPOSE 3001
CMD ["node", "server/index.mjs"]
