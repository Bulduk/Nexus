import * as ccxt from "ccxt";
import { logger } from "./logger";

// Public market-data exchange. Binance.com blocks Replit's IP range with HTTP 451
// ("restricted location"), so we use KuCoin by default — it serves the same
// USDT spot pairs and is accessible globally. Override with PUBLIC_EXCHANGE env
// var (any ccxt id, e.g. "okx", "kucoin", "coinbase", "kraken").
const PUBLIC_EXCHANGE_ID = process.env["PUBLIC_EXCHANGE"] ?? "kucoin";

function makePublicExchange(): ccxt.Exchange {
  const Cls = (ccxt as unknown as Record<string, new (cfg: ccxt.Params) => ccxt.Exchange>)[
    PUBLIC_EXCHANGE_ID
  ];
  if (!Cls) {
    throw new Error(`Unknown ccxt exchange id: ${PUBLIC_EXCHANGE_ID}`);
  }
  return new Cls({
    enableRateLimit: true,
    options: { defaultType: "spot" },
  });
}

const publicExchange = makePublicExchange();
export const publicExchangeId = PUBLIC_EXCHANGE_ID;

let publicMarketsLoadedAt = 0;
async function ensureMarkets(): Promise<void> {
  const now = Date.now();
  // Reload every 6h
  if (now - publicMarketsLoadedAt < 6 * 60 * 60 * 1000) return;
  try {
    await publicExchange.loadMarkets();
    publicMarketsLoadedAt = now;
  } catch (err) {
    logger.warn({ err, exchange: PUBLIC_EXCHANGE_ID }, "Failed to load markets");
  }
}

export interface TickerSnapshot {
  symbol: string;
  price: number;
  change: number;
  high: number;
  low: number;
  volQuote: string;
  volume: number;
  ts: number;
}

function formatBigNumber(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
}

export async function fetchTickers(symbols: string[]): Promise<TickerSnapshot[]> {
  await ensureMarkets();
  const out: TickerSnapshot[] = [];
  for (const sym of symbols) {
    try {
      const t = await publicExchange.fetchTicker(sym);
      const last = (t.last ?? t.close ?? 0) as number;
      const baseVol = (t.baseVolume ?? 0) as number;
      const quoteVol = (t.quoteVolume ?? last * baseVol) as number;
      out.push({
        symbol: sym,
        price: last,
        change: (t.percentage ?? 0) as number,
        high: (t.high ?? last) as number,
        low: (t.low ?? last) as number,
        volQuote: formatBigNumber(quoteVol),
        volume: baseVol,
        ts: (t.timestamp ?? Date.now()) as number,
      });
    } catch (err) {
      logger.warn({ err, sym }, "fetchTicker failed");
    }
  }
  return out;
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export async function fetchOhlcv(
  symbol: string,
  timeframe: string = "15m",
  limit: number = 60,
): Promise<Candle[]> {
  await ensureMarkets();
  const raw = await publicExchange.fetchOHLCV(symbol, timeframe, undefined, limit);
  return raw.map((c) => ({
    time: c[0] ?? 0,
    open: c[1] ?? 0,
    high: c[2] ?? 0,
    low: c[3] ?? 0,
    close: c[4] ?? 0,
    volume: c[5] ?? 0,
  })) as Candle[];
}

export interface OrderbookSnapshot {
  symbol: string;
  bidWall: number;
  askWall: number;
  imbalance: number;
  spreadPct: number;
  topBid: number;
  topAsk: number;
  ts: number;
}

export async function fetchOrderbook(
  symbol: string,
  depth: number = 25,
): Promise<OrderbookSnapshot> {
  await ensureMarkets();
  const ob = await publicExchange.fetchOrderBook(symbol, depth);
  const bids = ob.bids.slice(0, depth);
  const asks = ob.asks.slice(0, depth);
  const bidVol = bids.reduce((s, b) => s + (b[1] ?? 0), 0);
  const askVol = asks.reduce((s, a) => s + (a[1] ?? 0), 0);
  const total = bidVol + askVol;
  const imbalance = total === 0 ? 0 : ((bidVol - askVol) / total) * 100;
  const topBid = bids[0]?.[0] ?? 0;
  const topAsk = asks[0]?.[0] ?? 0;
  const spreadPct = topAsk === 0 ? 0 : ((topAsk - topBid) / topAsk) * 100;
  return {
    symbol,
    bidWall: bidVol,
    askWall: askVol,
    imbalance,
    spreadPct,
    topBid,
    topAsk,
    ts: Date.now(),
  };
}

// Live trading client — instantiated per request only when API keys exist.
// We never store keys; they are read from process.env at request time and the
// instance is GC'd after use. The server refuses to act unless `enabled` is true.
export function getLiveBinance(): ccxt.binance | null {
  const apiKey = process.env["BINANCE_API_KEY"];
  const secret = process.env["BINANCE_API_SECRET"];
  if (!apiKey || !secret) return null;
  return new ccxt.binance({
    apiKey,
    secret,
    enableRateLimit: true,
    options: { defaultType: "spot" },
  });
}

export function isLiveTradingConfigured(): boolean {
  return Boolean(process.env["BINANCE_API_KEY"] && process.env["BINANCE_API_SECRET"]);
}
