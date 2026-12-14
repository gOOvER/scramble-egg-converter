# syntax=docker/dockerfile:1

# ── Stage 1: Node.js 26 build & unit-test stage ──────────────────────────────
FROM node:26-slim AS test

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json eslint.config.mjs esbuild.js ./
COPY src ./src

RUN npm run package && npm run test:unit && ./node_modules/.bin/esbuild src/web-server.ts --bundle --platform=node --format=cjs --minify --outfile=dist/web-server.js

CMD ["npm", "run", "test:unit"]

# ── Stage 2: Lightweight Node.js 26 Standalone Web UI ────────────────────────
FROM node:26-slim AS web

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY --from=test /app/dist/web-server.js ./web-server.js

USER node
EXPOSE 8080

CMD ["node", "web-server.js"]
