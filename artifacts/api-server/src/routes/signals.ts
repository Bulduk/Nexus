import { Router, type IRouter } from "express";
import { fetchOhlcv, fetchOrderbook } from "../lib/exchange";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const WATCHLIST = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT"];
const SOURCES = ["mirofish", "betafish", "onyx", "openclaw"];

interface SignalEvent {
  type: "signal";
  source: string;
  symbol: string;
  direction: "LONG" | "SHORT";
  confidence: number;
  reason: string;
  price: number;
  imbalance: number;
  spread_pct: number;
  timestamp: string;
}

async function buildSignalForSymbol(symbol: string): Promise<SignalEvent | null> {
  try {
    const [candles, ob] = await Promise.all([
      fetchOhlcv(symbol, "15m", 30),
      fetchOrderbook(symbol, 25),
    ]);
    if (candles.length < 5) return null;
    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 5];
    if (!last || !prev) return null;

    const change = ((last.close - prev.close) / prev.close) * 100;
    // Direction biased by both 15m momentum and orderbook imbalance.
    const score = change * 0.6 + ob.imbalance * 0.4;
    const direction: "LONG" | "SHORT" = score >= 0 ? "LONG" : "SHORT";

    // Confidence: 50 baseline + abs(score) * 5, clamped 50-95
    const rawConf = 50 + Math.abs(score) * 5;
    const confidence = Math.max(50, Math.min(95, Math.round(rawConf)));

    const source = SOURCES[Math.floor(Math.random() * SOURCES.length)] ?? "mirofish";

    let reason = "";
    if (Math.abs(change) > Math.abs(ob.imbalance) * 0.05) {
      reason = `15m momentum ${change.toFixed(2)}% — yapısal kırılım`;
    } else {
      reason = `orderbook imbalance ${ob.imbalance.toFixed(1)}% — derinlik baskısı`;
    }

    return {
      type: "signal",
      source,
      symbol,
      direction,
      confidence,
      reason,
      price: last.close,
      imbalance: Number(ob.imbalance.toFixed(2)),
      spread_pct: Number(ob.spreadPct.toFixed(4)),
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    logger.warn({ err, symbol }, "signal build failed");
    return null;
  }
}

router.get("/signals/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  res.write(
    `data: ${JSON.stringify({ type: "handshake", message: "SSE connected — real-data signal stream" })}\n\n`,
  );

  let closed = false;
  let cursor = 0;

  const tick = async () => {
    if (closed) return;
    const symbol = WATCHLIST[cursor % WATCHLIST.length] ?? "BTC/USDT";
    cursor += 1;
    const sig = await buildSignalForSymbol(symbol);
    if (!closed && sig) {
      res.write(`data: ${JSON.stringify(sig)}\n\n`);
    }
  };

  // Send first signal immediately, then every 8s
  void tick();
  const interval = setInterval(tick, 8000);
  const heartbeat = setInterval(() => {
    if (!closed) res.write(`: heartbeat ${Date.now()}\n\n`);
  }, 20000);

  req.on("close", () => {
    closed = true;
    clearInterval(interval);
    clearInterval(heartbeat);
    res.end();
  });
});

export default router;
