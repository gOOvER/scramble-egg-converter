# syntax=docker/dockerfile:1

# ── Stage 1: Node.js 26 build & unit-test stage (identical to Cloudflare Pages build) ──
FROM node:26-slim AS test

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json eslint.config.mjs esbuild.js ./
COPY src ./src
COPY web ./web

RUN npm run package && npm run test:unit && npm run build:web

CMD ["npm", "run", "test:unit"]

# ── Stage 2: Static Web Server serving the exact Cloudflare Pages `web/dist` bundle ────
FROM nginx:alpine AS web

COPY --from=test /app/web/dist /usr/share/nginx/html

EXPOSE 80
