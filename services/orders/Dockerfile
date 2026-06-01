FROM node:24-slim AS base
RUN corepack enable pnpm

WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/ ./packages/
COPY services/orders/package.json ./services/orders/

RUN pnpm install --frozen-lockfile

COPY services/orders/ ./services/orders/
RUN pnpm --filter @project-titan/types run build
RUN pnpm --filter @project-titan/errors run build
RUN pnpm --filter @project-titan/logger run build
RUN pnpm --filter @project-titan/config run build
RUN pnpm --filter @project-titan/orders run build

# Production stage: deploy only prod dependencies (no devDependencies, no test tooling)
FROM node:24-slim AS production
RUN corepack enable pnpm
WORKDIR /app

COPY --from=base /app/pnpm-workspace.yaml /app/package.json /app/pnpm-lock.yaml /app/tsconfig.base.json ./
COPY --from=base /app/packages/ ./packages/
COPY --from=base /app/services/orders/ ./services/orders/
COPY --from=base /app/node_modules/ ./node_modules/

RUN pnpm --filter @project-titan/orders deploy --prod /app/deploy --legacy

FROM node:24-slim AS runtime
WORKDIR /app
COPY --from=production /app/deploy ./
EXPOSE 3000
CMD ["node", "dist/main.js"]
