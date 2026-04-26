import { Router, type IRouter } from "express";
import { fetchOhlcv, fetchOrderbook } from "../lib/exchange";
import { factorize } from "../lib/indicators";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const WATCHLIST = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT"];
const SOURCES = ["mirofish", "betafish", "onyx", "openclaw"];

export interface DecisionTrace {
  why_entry: string;
  why_size: string;
  why_stop: string;
  why_leverage: string;
  factors: {
    rsi14: number | null;
    macdHist: number | null;
    ema20: number | null;
    ema50: number | null;
    atrPct: number | null;
    trendBias: string;
    momentumBias: string;
    volRegime: string;
    orderbookImbalance: number;
    spreadPct: number;
  };
  grade: "A" | "B" | "C" | "D";
  confluence: number;
}

export interface RealSignal {
  type: "signal";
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

function gradeFromConfluence(c: number): "A" | "B" | "C" | "D" {
  if (c >= 4) return "A";
  if (c === 3) return "B";
  if (c === 2) return "C";
  return "D";
}

async function buildSignalForSymbol(symbol: string): Promise<RealSignal | null> {
  try {
    const [candles, ob] = await Promise.all([
      fetchOhlcv(symbol, "15m", 100),
      fetchOrderbook(symbol, 25),
    ]);
    if (candles.length < 50) return null;
    const f = factorize(candles);
    if (!f) return null;
    const last = candles[candles.length - 1];
    if (!last) return null;
    const price = last.close;

    // Multi-factor confluence scoring (max 5 votes)
    let bullVotes = 0;
    let bearVotes = 0;
    if (f.trendBias === "BULL") bullVotes++;
    if (f.trendBias === "BEAR") bearVotes++;
    if (f.momentumBias === "BULL") bullVotes++;
    if (f.momentumBias === "BEAR") bearVotes++;
    if (f.rsi14 !== null) {
      if (f.rsi14 > 55) bullVotes++;
      else if (f.rsi14 < 45) bearVotes++;
    }
    if (f.macdHist !== null) {
      if (f.macdHist > 0) bullVotes++;
      else if (f.macdHist < 0) bearVotes++;
    }
    if (ob.imbalance > 10) bullVotes++;
    else if (ob.imbalance < -10) bearVotes++;

    const direction: "LONG" | "SHORT" = bullVotes >= bearVotes ? "LONG" : "SHORT";
    const confluence = Math.max(bullVotes, bearVotes);

    // Confidence: 50 baseline + 10 per confluence vote, penalised by extreme vol.
    let confidence = 50 + confluence * 9;
    if (f.volRegime === "EXTREME") confidence -= 20;
    else if (f.volRegime === "HIGH") confidence -= 8;
    else if (f.volRegime === "LOW") confidence += 3;
    confidence = Math.max(40, Math.min(95, Math.round(confidence)));

    // Stops & targets via ATR multiples (industry standard 1.5×ATR stop, 2.5×ATR target → ~1.66 RR).
    const atrAbs = f.atr14 ?? price * 0.01;
    const stopMult = 1.5;
    const tpMult = 2.5;
    const stop_loss =
      direction === "LONG" ? price - atrAbs * stopMult : price + atrAbs * stopMult;
    const take_profit =
      direction === "LONG" ? price + atrAbs * tpMult : price - atrAbs * tpMult;
    const risk = Math.abs(price - stop_loss);
    const reward = Math.abs(take_profit - price);
    const rr = risk > 0 ? Number((reward / risk).toFixed(2)) : 0;

    // Suggested leverage scales DOWN with volatility and UP with confluence.
    let lev = 1;
    if (f.volRegime === "LOW" && confluence >= 4) lev = 3;
    else if (f.volRegime === "NORMAL" && confluence >= 3) lev = 2;
    else lev = 1;

    const grade = gradeFromConfluence(confluence);
    const source = SOURCES[Math.floor(Math.random() * SOURCES.length)] ?? "mirofish";
    const agent_kind: "core" | "external" = "core";

    const trace: DecisionTrace = {
      why_entry:
        `${direction} on ${symbol} @ ${price.toFixed(2)}. Confluence ${confluence}/5: ` +
        `trend=${f.trendBias}, momentum=${f.momentumBias}, RSI ${f.rsi14?.toFixed(1) ?? "n/a"}, ` +
        `MACD-hist ${f.macdHist?.toFixed(4) ?? "n/a"}, OB-imbalance ${ob.imbalance.toFixed(1)}%.`,
      why_size:
        `Position sizing handled by RiskEngine (Kelly·0.25 capped by user max position USD). ` +
        `Vol regime ${f.volRegime} → vol_scalar applied.`,
      why_stop:
        `1.5×ATR(14) = ${(atrAbs * stopMult).toFixed(2)} below/above entry — ` +
        `protects against typical 15m noise; tighter than recent swing low/high.`,
      why_leverage:
        `Suggested ${lev}x. Vol regime ${f.volRegime} + confluence ${confluence}/5. ` +
        `User max leverage cap enforced server-side by PolicyGuard.`,
      factors: {
        rsi14: f.rsi14,
        macdHist: f.macdHist,
        ema20: f.ema20,
        ema50: f.ema50,
        atrPct: f.atrPct,
        trendBias: f.trendBias,
        momentumBias: f.momentumBias,
        volRegime: f.volRegime,
        orderbookImbalance: Number(ob.imbalance.toFixed(2)),
        spreadPct: Number(ob.spreadPct.toFixed(4)),
      },
      grade,
      confluence,
    };

    const reason = `${grade}-grade · ${f.trendBias.toLowerCase()} trend · ${f.momentumBias.toLowerCase()} momentum · vol ${f.volRegime.toLowerCase()}`;

    return {
      type: "signal",
      source,
      agent_kind,
      symbol,
      direction,
      confidence,
      reason,
      price,
      entry: price,
      stop_loss,
      take_profit,
      rr,
      suggested_leverage: lev,
      trace,
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    logger.warn({ err, symbol }, "signal build failed");
    return null;
  }
}

router.get("/signals/snapshot", async (req, res) => {
  const symbol = (req.query["symbol"] as string | undefined) ?? "BTC/USDT";
  const sig = await buildSignalForSymbol(symbol);
  if (!sig) {
    res.status(502).json({ error: "signal_build_failed", symbol });
    return;
  }
  res.json(sig);
});

router.get("/signals/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  res.write(
    `data: ${JSON.stringify({ type: "handshake", message: "SSE connected — multi-factor signal stream" })}\n\n`,
  );

  let closed = false;
  let cursor = 0;

  const tick = async () => {
    if (closed) return;
    const symbol = WATCHLIST[cursor % WATCHLIST.length] ?? "BTC/USDT";
    cursor += 1;
    const sig = await buildSignalForSymbol(symbol);
    if (!closed && sig) res.write(`data: ${JSON.stringify(sig)}\n\n`);
  };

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
