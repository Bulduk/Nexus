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
  - `/api/signals/stream` (SSE) + `/api/signals/snapshot?symbol=...` — multi-factor signal engine with `DecisionTrace` (RSI/EMA/MACD/ATR/orderflow → grade A–D + confluence 0–5)
  - `/api/risk/{profile,status,arm,kill,equity-snapshot}` — server-persisted `RiskProfile` (`data/risk-profile.json`) with kill-switch and live-arm toggles
  - `/api/intent/{evaluate,submit,close,flatten-all}` — full Intent → PolicyGuard (11 hard checks) → ccxt order with idempotent `clientOrderId` → JSONL ledger pipeline
  - `/api/ledger` + `/api/ledger/positions` — append-only audit trail (`data/ledger.jsonl`) and server-side open positions (`data/positions.json`)
  - `/api/agents/*`, legacy `/api/trade/*`, `/api/system/status`
- **dataclaw** (`artifacts/dataclaw`) — React + Vite + Tailwind v4 trading dashboard ("Nexus O.S."). Nav (fixed labels): Control/AI Chat → Signals/Live Feed → Portfolio/Risk&Exec → Agents/AI Team → Config/Exchanges → Admin/Vault&Keys. The **Portfolio** tab (`PortfolioPanel`) has inner tabs: Live (risk sliders + ARM/KILL + Intent submitter with PolicyGuard preview + server-side open positions), Paper (legacy in-browser sim), Ledger (filterable audit trail). Calls `/api/*` root-relative through the proxy. State persisted in `localStorage` via zustand. Design: Atmospheric Glass tokens (bg #0b1326, glass cards, accent #00FFB2, text #dae2fd).
- **nexus-mobile** (`artifacts/nexus-mobile`) — Expo React Native mobile app (preview at `/mobile/`). 5 tabs: Dashboard (live BTC/ETH/SOL/BNB tickers, kill switch, system status), Signals (DecisionTrace cards per symbol, grade A–D, polled 8s), Portfolio (ARM/KILL buttons, open positions, risk limits), Ledger (filterable audit log, 200 entries), Settings (risk stepper sliders, vault key info). Uses `lib/api.ts` with `EXPO_PUBLIC_DOMAIN` base URL. Colors match web Atmospheric Glass palette.

## Trading + AI Integration Notes

- **Public market data**: CCXT with KuCoin by default (Binance.com is geo-blocked from Replit IPs with HTTP 451). Override with `PUBLIC_EXCHANGE` env var (any ccxt id, e.g. `okx`, `coinbase`, `kraken`). KuCoin orderbook depth is auto-snapped to 20 / 100 (its only allowed buckets).
- **Live trading (real money)**: disabled unless `{EXCHANGE}_API_KEY` and `{EXCHANGE}_API_SECRET` (and `{EXCHANGE}_API_PASSPHRASE` for `okx`/`kucoin`) secrets exist for one of `binance`, `bybit`, `okx`, `kucoin`, `kraken`. Submitting `mode:"live"` additionally requires `liveTradingArmed=true` in the persisted risk profile. Order is placed via ccxt `createOrder` with `clientOrderId = intentId` for exchange-side idempotency, after a `loadMarkets()` preflight that snaps qty to amount precision and rejects below-minimum lots.
- **PolicyGuard (server-enforced)**: every `/intent/submit` runs 11 checks — kill_switch, live_armed (only for `mode:"live"`), idempotency (intent_id dedupe 5min window), confidence_floor (split core vs external), leverage_ceiling, position_size_cap, gross_exposure, open_positions_cap, volatility_circuit (max ATR%), cooldown (per-symbol seconds), daily_loss_limit, max_drawdown, intent_ttl. Any failed check → `order_rejected` ledger entry, no exchange call. Position sizing is quarter-Kelly (`min(0.25 × confidence_edge, max_position_usd)`) scaled down further when ATR% is high.
- **AI**: uses the Anthropic AI integration (env `AI_INTEGRATIONS_ANTHROPIC_BASE_URL`, `AI_INTEGRATIONS_ANTHROPIC_API_KEY`). Model `claude-sonnet-4-6`. No own key required.
- **api-server build**: `ccxt` and `@anthropic-ai/sdk` are externalized in `artifacts/api-server/build.mjs` (ccxt has many optional drivers that should not be bundled).
- **Persistence**: `artifacts/api-server/data/{risk-profile.json,ledger.jsonl,positions.json}` — survives restarts; safe to delete to factory-reset. Defaults: maxLeverage 3x, maxPositionSize $250, maxGrossExposure $1000, dailyLossLimit $100, maxDrawdown 15%, minConfidence core 70% / external 85%, cooldown 60s, maxAtrPct 4%, kill+arm both off.
