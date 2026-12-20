FROM node:26-alpine AS base
RUN npm install -g pnpm@11.22.0
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS prod-deps
RUN pnpm install --prod --frozen-lockfile

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

FROM node:26-alpine AS runner
LABEL org.opencontainers.image.source="https://github.com/ejdhindsa/unwreck-api"

ENV NODE_ENV=production
WORKDIR /app

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=base --chown=node:node /app/package.json ./package.json

USER node

EXPOSE 3000

CMD ["node", "dist/server.js"]
