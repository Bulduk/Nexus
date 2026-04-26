import type { Candle } from "./exchange";

export function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i++) sum += values[i] ?? 0;
  return sum / period;
}

export function ema(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  const seed = sma(values.slice(0, period), period);
  if (seed === null) return null;
  let e = seed;
  for (let i = period; i < values.length; i++) e = ((values[i] ?? 0) - e) * k + e;
  return e;
}

export function emaSeries(values: number[], period: number): number[] {
  const out: number[] = [];
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let seed = 0;
  for (let i = 0; i < period; i++) seed += values[i] ?? 0;
  seed /= period;
  out.push(seed);
  for (let i = period; i < values.length; i++) {
    const prev = out[out.length - 1] ?? 0;
    out.push(((values[i] ?? 0) - prev) * k + prev);
  }
  return out;
}

export function rsi(values: number[], period: number = 14): number | null {
  if (values.length < period + 1) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = (values[i] ?? 0) - (values[i - 1] ?? 0);
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgG = gain / period;
  let avgL = loss / period;
  for (let i = period + 1; i < values.length; i++) {
    const d = (values[i] ?? 0) - (values[i - 1] ?? 0);
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgG = (avgG * (period - 1) + g) / period;
    avgL = (avgL * (period - 1) + l) / period;
  }
  if (avgL === 0) return 100;
  const rs = avgG / avgL;
  return 100 - 100 / (1 + rs);
}

export interface MacdResult {
  macd: number;
  signal: number;
  hist: number;
}

export function macd(values: number[], fast = 12, slow = 26, signalP = 9): MacdResult | null {
  if (values.length < slow + signalP) return null;
  const fastSer = emaSeries(values, fast);
  const slowSer = emaSeries(values, slow);
  const offset = slow - fast;
  const macdSer: number[] = [];
  for (let i = 0; i < slowSer.length; i++) {
    const f = fastSer[i + offset];
    const s = slowSer[i];
    if (f === undefined || s === undefined) continue;
    macdSer.push(f - s);
  }
  if (macdSer.length < signalP) return null;
  const sigSer = emaSeries(macdSer, signalP);
  const m = macdSer[macdSer.length - 1] ?? 0;
  const s = sigSer[sigSer.length - 1] ?? 0;
  return { macd: m, signal: s, hist: m - s };
}

export function atr(candles: Candle[], period: number = 14): number | null {
  if (candles.length < period + 1) return null;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    if (!c || !prev) continue;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prev.close),
      Math.abs(c.low - prev.close),
    );
    trs.push(tr);
  }
  return sma(trs.slice(-period), period);
}

export interface FactorScore {
  rsi14: number | null;
  ema20: number | null;
  ema50: number | null;
  macdHist: number | null;
  atr14: number | null;
  atrPct: number | null;
  trendBias: "BULL" | "BEAR" | "NEUTRAL";
  momentumBias: "BULL" | "BEAR" | "NEUTRAL";
  volRegime: "LOW" | "NORMAL" | "HIGH" | "EXTREME";
}

export function factorize(candles: Candle[]): FactorScore | null {
  const closes = candles.map((c) => c.close);
  if (closes.length < 50) return null;
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const r14 = rsi(closes, 14);
  const m = macd(closes, 12, 26, 9);
  const a14 = atr(candles, 14);
  const last = closes[closes.length - 1] ?? 0;
  const atrPct = a14 && last ? (a14 / last) * 100 : null;

  let trend: FactorScore["trendBias"] = "NEUTRAL";
  if (e20 !== null && e50 !== null) {
    if (last > e20 && e20 > e50) trend = "BULL";
    else if (last < e20 && e20 < e50) trend = "BEAR";
  }

  let momentum: FactorScore["momentumBias"] = "NEUTRAL";
  if (m && r14 !== null) {
    if (m.hist > 0 && r14 > 50) momentum = "BULL";
    else if (m.hist < 0 && r14 < 50) momentum = "BEAR";
  }

  let regime: FactorScore["volRegime"] = "NORMAL";
  if (atrPct !== null) {
    if (atrPct < 0.4) regime = "LOW";
    else if (atrPct < 1.5) regime = "NORMAL";
    else if (atrPct < 3.0) regime = "HIGH";
    else regime = "EXTREME";
  }

  return {
    rsi14: r14,
    ema20: e20,
    ema50: e50,
    macdHist: m ? m.hist : null,
    atr14: a14,
    atrPct,
    trendBias: trend,
    momentumBias: momentum,
    volRegime: regime,
  };
}
