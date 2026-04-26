# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Artifacts

- **api-server** (`artifacts/api-server`) — Express 5 backend at `/api`. Routes:
  - `/api/markets/{ticker,ohlcv,orderbook}` — public market data via CCXT
  - `/api/chat` — Anthropic Claude (`claude-sonnet-4-6`) via Replit AI integration
  - `/api/agents/*`, `/api/signals/stream` (SSE), `/api/trade/*`, `/api/system/status`
- **dataclaw** (`artifacts/dataclaw`) — React + Vite + Tailwind v4 trading dashboard ("Nexus O.S."). Calls `/api/*` root-relative through the proxy. State persisted in `localStorage` via zustand.

## Trading + AI Integration Notes

- **Public market data**: CCXT with KuCoin by default (Binance.com is geo-blocked from Replit IPs with HTTP 451). Override with `PUBLIC_EXCHANGE` env var (any ccxt id, e.g. `okx`, `coinbase`, `kraken`).
- **Live trading**: disabled unless both `BINANCE_API_KEY` and `BINANCE_API_SECRET` are present as Replit secrets. Default mode is paper/SIM. Live order endpoint also requires `confirm: true` in the request body.
- **AI**: uses the Anthropic AI integration (env `AI_INTEGRATIONS_ANTHROPIC_BASE_URL`, `AI_INTEGRATIONS_ANTHROPIC_API_KEY`). Model `claude-sonnet-4-6`. No own key required.
- **api-server build**: `ccxt` and `@anthropic-ai/sdk` are externalized in `artifacts/api-server/build.mjs` (ccxt has many optional drivers that should not be bundled).
