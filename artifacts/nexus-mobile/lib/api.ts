const getDomain = (): string =>
  (process.env["EXPO_PUBLIC_DOMAIN"] as string | undefined) ?? "localhost:8080";

const getBase = (): string => `https://${getDomain()}/api`;

export async function apiGet<T>(path: string): Promise<T> {
  const url = `${getBase()}${path}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${path}`);
  return res.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const url = `${getBase()}${path}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = data as { error?: string };
    throw new Error(err.error ?? `HTTP ${res.status}`);
  }
  return data as T;
}

export interface Ticker {
  symbol: string;
  price: number;
  change: number;
  volQuote: string;
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OhlcvResp {
  symbol: string;
  timeframe: string;
  candles: Candle[];
}

export interface DecisionTrace {
  why_entry: string;
  why_size: string;
  why_stop: string;
  why_leverage: string;
  factors: Record<string, number | string | null>;
  grade: "A" | "B" | "C" | "D";
  confluence: number;
}

export interface Signal {
  type: string;
  source: string;
  agent_kind: "core" | "external";
  symbol: string;
  direction: "LONG" | "SHORT";
  confidence: number;
  reason: string;
  price: number;
  entry: number;
  stop_loss: number;
  take_profit: number;
  rr: number;
  suggested_leverage: number;
  trace: DecisionTrace;
  timestamp: string;
}

export interface RiskProfile {
  maxLeverage: number;
  maxPositionSizeUsd: number;
  maxGrossExposureUsd: number;
  maxOpenPositions: number;
  dailyLossLimitUsd: number;
  maxDrawdownPct: number;
  minConfidenceCore: number;
  minConfidenceExternal: number;
  cooldownSecPerSymbol: number;
  maxAtrPct: number;
  killSwitchEngaged: boolean;
  liveTradingArmed: boolean;
  updatedAt: number;
}

export interface RiskStatus {
  profile: RiskProfile;
  stats: { isoDate: string; realizedPnlUsd: number; tradeCount: number; drawdownPct: number };
  open_positions: number;
  gross_exposure_usd: number;
  daily_loss_remaining_usd: number;
  capacity_remaining_usd: number;
}

export interface OpenPosition {
  intentId: string;
  symbol: string;
  side: string;
  qty: number;
  entryPrice: number;
  notionalUsd: number;
  exchange: string;
  mode: string;
  openedAt: number;
}

export interface LedgerEntry {
  id: string;
  ts: number;
  type: string;
  intentId?: string;
  symbol?: string;
  side?: string;
  notionalUsd?: number;
  qty?: number;
  price?: number;
  exchange?: string;
  mode?: string;
  agent?: string;
  detail: string;
}
