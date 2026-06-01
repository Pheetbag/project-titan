FROM node:24-slim AS base
RUN corepack enable pnpm

WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/ ./packages/
COPY services/invoices/package.json ./services/invoices/

RUN pnpm install --frozen-lockfile

COPY services/invoices/ ./services/invoices/
RUN pnpm --filter @project-titan/types run build
RUN pnpm --filter @project-titan/errors run build
RUN pnpm --filter @project-titan/logger run build
RUN pnpm --filter @project-titan/config run build
RUN pnpm --filter @project-titan/invoices run build

# Production stage: deploy only prod dependencies (no devDependencies, no test tooling)
FROM node:24-slim AS production
RUN corepack enable pnpm
WORKDIR /app

COPY --from=base /app/pnpm-workspace.yaml /app/package.json /app/pnpm-lock.yaml /app/tsconfig.base.json ./
COPY --from=base /app/packages/ ./packages/
COPY --from=base /app/services/invoices/ ./services/invoices/
COPY --from=base /app/node_modules/ ./node_modules/

RUN pnpm --filter @project-titan/invoices deploy --prod /app/deploy --legacy

FROM node:24-slim AS runtime
WORKDIR /app
COPY --from=production /app/deploy ./
EXPOSE 3001
CMD ["node", "dist/main.js"]
