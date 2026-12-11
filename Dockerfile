FROM node:22-alpine AS builder
WORKDIR /build

COPY package.json package-lock.json tsconfig.json ./
RUN npm ci

COPY src ./src
RUN npm run typecheck && npm run build

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    MCP_TRANSPORT=http \
    MCP_HOST=0.0.0.0 \
    MCP_PORT=3100 \
    DATATOWN_API_URL=https://datatown-lab-br72amyrxa-uc.a.run.app \
    DATATOWN_SESSION_ID=docker-mcp-session

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /build/dist ./dist

USER node
EXPOSE 3100

CMD ["node", "dist/index.js", "--http"]
