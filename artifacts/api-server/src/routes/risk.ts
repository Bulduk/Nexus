import { Router, type IRouter } from "express";
import {
  loadRiskProfile,
  saveRiskProfile,
  setKillSwitch,
  armLiveTrading,
  getDailyStats,
  recordEquitySnapshot,
} from "../lib/risk";
import { listOpenPositions, appendEntry } from "../lib/ledger";

const router: IRouter = Router();

router.get("/risk/profile", (_req, res) => {
  res.json(loadRiskProfile());
});

router.post("/risk/profile", (req, res) => {
  const body = req.body ?? {};
  const next = saveRiskProfile(body);
  appendEntry({ type: "note", detail: "risk profile updated", data: { ...body } });
  res.json(next);
});

router.post("/risk/kill", (req, res) => {
  const engaged = Boolean(req.body?.engaged ?? true);
  const next = setKillSwitch(engaged);
  appendEntry({
    type: "kill",
    detail: engaged ? "KILL SWITCH engaged — all live orders blocked" : "kill switch released",
  });
  res.json(next);
});

router.post("/risk/arm", (req, res) => {
  const armed = Boolean(req.body?.armed ?? true);
  const next = armLiveTrading(armed);
  appendEntry({
    type: "note",
    detail: armed ? "live trading ARMED" : "live trading disarmed",
  });
  res.json(next);
});

router.get("/risk/status", (_req, res) => {
  const profile = loadRiskProfile();
  const stats = getDailyStats();
  const open = listOpenPositions();
  const grossExposure = open.reduce((s, p) => s + p.notionalUsd, 0);
  res.json({
    profile,
    stats,
    open_positions: open.length,
    gross_exposure_usd: Number(grossExposure.toFixed(2)),
    daily_loss_remaining_usd: Math.max(0, profile.dailyLossLimitUsd + stats.realizedPnlUsd),
    capacity_remaining_usd: Math.max(0, profile.maxGrossExposureUsd - grossExposure),
  });
});

router.post("/risk/equity-snapshot", (req, res) => {
  const equity = Number(req.body?.equity_usd ?? 0);
  if (Number.isFinite(equity) && equity > 0) recordEquitySnapshot(equity);
  res.json({ ok: true });
});

export default router;
