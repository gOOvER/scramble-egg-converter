# syntax=docker/dockerfile:1

# ── Stage 1: Node.js 26 build & unit-test stage ──────────────────────────────
FROM node:26-slim AS test

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json eslint.config.mjs esbuild.js ./
COPY src ./src

RUN npm run package && npm run test:unit

CMD ["npm", "run", "test:unit"]

# ── Stage 2: Interactive VS Code (code-server) with extension pre-installed ──
FROM codercom/code-server:latest AS vscode

USER coder

# Install compiled extension directly into code-server's extensions directory
ARG EXT_DIR=/home/coder/.local/share/code-server/extensions/goover.scramble-egg-converter-0.1.0
RUN mkdir -p "${EXT_DIR}" /home/coder/workspace

COPY --chown=coder:coder --from=test /app/package.json "${EXT_DIR}/package.json"
COPY --chown=coder:coder --from=test /app/dist "${EXT_DIR}/dist"
COPY --chown=coder:coder README.md CHANGELOG.md "${EXT_DIR}/"
COPY --chown=coder:coder samples /home/coder/workspace/

EXPOSE 8080

ENTRYPOINT ["code-server", "--bind-addr", "0.0.0.0:8080", "--auth", "none", "--disable-telemetry", "--disable-workspace-trust", "/home/coder/workspace"]
