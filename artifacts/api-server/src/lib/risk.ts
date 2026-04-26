import fs from "node:fs";
import path from "node:path";
import { logger } from "./logger";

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

const DEFAULT_PROFILE: RiskProfile = {
  maxLeverage: 3,
  maxPositionSizeUsd: 250,
  maxGrossExposureUsd: 1000,
  maxOpenPositions: 4,
  dailyLossLimitUsd: 100,
  maxDrawdownPct: 15,
  minConfidenceCore: 70,
  minConfidenceExternal: 85,
  cooldownSecPerSymbol: 60,
  maxAtrPct: 4.0,
  killSwitchEngaged: false,
  liveTradingArmed: false,
  updatedAt: Date.now(),
};

const DATA_DIR = path.resolve(process.cwd(), "data");
const RISK_FILE = path.join(DATA_DIR, "risk-profile.json");

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

let cachedProfile: RiskProfile | null = null;

export function loadRiskProfile(): RiskProfile {
  if (cachedProfile) return cachedProfile;
  try {
    if (fs.existsSync(RISK_FILE)) {
      const raw = JSON.parse(fs.readFileSync(RISK_FILE, "utf8")) as Partial<RiskProfile>;
      cachedProfile = { ...DEFAULT_PROFILE, ...raw };
      return cachedProfile;
    }
  } catch (err) {
    logger.warn({ err }, "risk profile load failed; using defaults");
  }
  cachedProfile = { ...DEFAULT_PROFILE };
  return cachedProfile;
}

export function saveRiskProfile(updates: Partial<RiskProfile>): RiskProfile {
  ensureDataDir();
  const current = loadRiskProfile();
  const next: RiskProfile = { ...current, ...updates, updatedAt: Date.now() };
  next.maxLeverage = Math.max(1, Math.min(20, next.maxLeverage));
  next.maxPositionSizeUsd = Math.max(0, next.maxPositionSizeUsd);
  next.maxGrossExposureUsd = Math.max(next.maxPositionSizeUsd, next.maxGrossExposureUsd);
  next.maxOpenPositions = Math.max(1, Math.min(50, Math.floor(next.maxOpenPositions)));
  next.dailyLossLimitUsd = Math.max(0, next.dailyLossLimitUsd);
  next.maxDrawdownPct = Math.max(0, Math.min(100, next.maxDrawdownPct));
  next.minConfidenceCore = Math.max(50, Math.min(100, next.minConfidenceCore));
  next.minConfidenceExternal = Math.max(60, Math.min(100, next.minConfidenceExternal));
  next.cooldownSecPerSymbol = Math.max(0, next.cooldownSecPerSymbol);
  next.maxAtrPct = Math.max(0.1, Math.min(20, next.maxAtrPct));
  cachedProfile = next;
  fs.writeFileSync(RISK_FILE, JSON.stringify(next, null, 2));
  return next;
}

export function setKillSwitch(engaged: boolean): RiskProfile {
  return saveRiskProfile({ killSwitchEngaged: engaged });
}

export function armLiveTrading(armed: boolean): RiskProfile {
  return saveRiskProfile({ liveTradingArmed: armed });
}

// Position sizing — fractional Kelly capped by user max position size.
export interface SizingInput {
  equityUsd: number;
  confidencePct: number;
  atrPct: number | null;
  edgePct?: number;
  price: number;
}

export interface SizingResult {
  notionalUsd: number;
  qty: number;
  kellyFraction: number;
  reason: string;
}

export function computePositionSize(input: SizingInput, profile: RiskProfile): SizingResult {
  const { equityUsd, confidencePct, atrPct, price } = input;
  const conf = Math.max(0, Math.min(100, confidencePct)) / 100;
  // Edge proxy: confidence above 50% is "alpha".
  const winProb = 0.5 + (conf - 0.5) * 0.6;
  const winLossRatio = 1.6;
  const kellyRaw = winProb - (1 - winProb) / winLossRatio;
  // Quarter-Kelly to be safe.
  const kelly = Math.max(0, kellyRaw) * 0.25;

  // Volatility scalar — higher ATR => smaller size.
  let volScalar = 1;
  if (atrPct !== null) {
    if (atrPct >= 4) volScalar = 0.25;
    else if (atrPct >= 2) volScalar = 0.5;
    else if (atrPct >= 1) volScalar = 0.8;
  }

  const proposedNotional = equityUsd * kelly * volScalar;
  const cappedByPosition = Math.min(proposedNotional, profile.maxPositionSizeUsd);
  const finalNotional = Math.max(0, cappedByPosition);
  const qty = price > 0 ? finalNotional / price : 0;

  const reason =
    `kelly·0.25 = ${(kelly * 100).toFixed(2)}% of equity ($${equityUsd.toFixed(0)}) ` +
    `× vol_scalar ${volScalar.toFixed(2)} (ATR% ${atrPct?.toFixed(2) ?? "n/a"}) ` +
    `→ $${proposedNotional.toFixed(2)}; capped at user max $${profile.maxPositionSizeUsd}.`;

  return { notionalUsd: finalNotional, qty, kellyFraction: kelly * volScalar, reason };
}

// --- Daily PnL tracking (in-memory, resets at UTC midnight) ---
interface DailyStats {
  isoDate: string;
  realizedPnlUsd: number;
  tradeCount: number;
  highWaterEquity: number;
}

let dailyStats: DailyStats = {
  isoDate: new Date().toISOString().slice(0, 10),
  realizedPnlUsd: 0,
  tradeCount: 0,
  highWaterEquity: 0,
};

function rollIfNewDay(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (dailyStats.isoDate !== today) {
    dailyStats = {
      isoDate: today,
      realizedPnlUsd: 0,
      tradeCount: 0,
      highWaterEquity: dailyStats.highWaterEquity,
    };
  }
}

export function recordTradePnl(pnlUsd: number): void {
  rollIfNewDay();
  dailyStats.realizedPnlUsd += pnlUsd;
  dailyStats.tradeCount += 1;
}

export function recordEquitySnapshot(equityUsd: number): void {
  if (equityUsd > dailyStats.highWaterEquity) dailyStats.highWaterEquity = equityUsd;
}

export function getDailyStats(): DailyStats & { drawdownPct: number } {
  rollIfNewDay();
  const dd =
    dailyStats.highWaterEquity > 0
      ? Math.max(0, (dailyStats.highWaterEquity - (dailyStats.highWaterEquity + dailyStats.realizedPnlUsd)) / dailyStats.highWaterEquity) * 100
      : 0;
  return { ...dailyStats, drawdownPct: dd };
}

// --- Cooldown tracking per symbol ---
const lastTradeAt = new Map<string, number>();
export function recordTradeAt(symbol: string): void {
  lastTradeAt.set(symbol, Date.now());
}
export function secondsSinceLastTrade(symbol: string): number {
  const t = lastTradeAt.get(symbol);
  if (!t) return Infinity;
  return (Date.now() - t) / 1000;
}
