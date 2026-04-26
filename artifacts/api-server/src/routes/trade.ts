import { Router, type IRouter } from "express";
import { getLiveBinance, isLiveTradingConfigured } from "../lib/exchange";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.get("/trade/status", (_req, res) => {
  res.json({
    live_trading_configured: isLiveTradingConfigured(),
    exchange: "binance",
    note: isLiveTradingConfigured()
      ? "Server-side Binance keys are set. LIVE mode can place real orders."
      : "No Binance API keys present on the server. Only paper-mode flows will work for real order placement. Add BINANCE_API_KEY and BINANCE_API_SECRET as Replit secrets to enable LIVE.",
  });
});

router.get("/account/balance", async (_req, res) => {
  if (!isLiveTradingConfigured()) {
    res.json({
      live: false,
      message: "Live keys not set; client should use the paper engine balance.",
    });
    return;
  }
  try {
    const ex = getLiveBinance();
    if (!ex) {
      res.json({ live: false, message: "live keys missing" });
      return;
    }
    const bal = await ex.fetchBalance();
    const totals = bal.total ?? {};
    const trimmed: Record<string, number> = {};
    for (const [k, v] of Object.entries(totals)) {
      const num = Number(v);
      if (Number.isFinite(num) && num > 0) trimmed[k] = num;
    }
    res.json({ live: true, balances: trimmed });
  } catch (err) {
    logger.error({ err }, "balance fetch failed");
    res.status(502).json({ live: true, error: "balance_fetch_failed", detail: String(err) });
  }
});

router.post("/trade/order", async (req, res) => {
  const {
    mode,
    symbol,
    side,
    type = "market",
    amount,
    price,
    confirm,
  } = req.body ?? {};

  if (mode !== "live") {
    res.status(400).json({
      error: "wrong_mode",
      message:
        "Bu endpoint sadece LIVE modda kullanılabilir. Paper trading için frontend'in kendi simülasyon motoru çalışır.",
    });
    return;
  }
  if (confirm !== true) {
    res.status(400).json({
      error: "confirm_required",
      message:
        "LIVE emir göndermek için { confirm: true } parametresi gönderilmeli — kasıtsız emirleri önler.",
    });
    return;
  }
  if (!symbol || !side || !amount) {
    res.status(400).json({ error: "missing_fields", required: ["symbol", "side", "amount"] });
    return;
  }
  if (!isLiveTradingConfigured()) {
    res.status(412).json({
      error: "live_not_configured",
      message:
        "Sunucu tarafında BINANCE_API_KEY ve BINANCE_API_SECRET yok. Replit secrets'a ekleyin.",
    });
    return;
  }
  const sideLc = String(side).toLowerCase();
  if (sideLc !== "buy" && sideLc !== "sell") {
    res.status(400).json({ error: "invalid_side" });
    return;
  }

  try {
    const ex = getLiveBinance();
    if (!ex) {
      res.status(412).json({ error: "live_not_configured" });
      return;
    }
    const order = await ex.createOrder(
      String(symbol),
      String(type),
      sideLc as "buy" | "sell",
      Number(amount),
      price !== undefined ? Number(price) : undefined,
    );
    logger.info({ orderId: order.id, symbol, side, amount }, "live order placed");
    res.json({ ok: true, order });
  } catch (err) {
    logger.error({ err, symbol, side }, "order placement failed");
    res
      .status(502)
      .json({ ok: false, error: "order_failed", detail: err instanceof Error ? err.message : String(err) });
  }
});

export default router;
