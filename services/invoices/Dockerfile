FROM node:24-slim AS base
RUN corepack enable pnpm

WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/ ./packages/
COPY services/invoices/package.json ./services/invoices/

RUN pnpm install --frozen-lockfile

COPY services/invoices/ ./services/invoices/
RUN pnpm --filter @project-titan/types run build
RUN pnpm --filter @project-titan/errors run build
RUN pnpm --filter @project-titan/logger run build
RUN pnpm --filter @project-titan/config run build
RUN pnpm --filter @project-titan/invoices run build

FROM node:24-slim AS production
WORKDIR /app
COPY --from=base /app ./
EXPOSE 3001
CMD ["node", "services/invoices/dist/main.js"]
