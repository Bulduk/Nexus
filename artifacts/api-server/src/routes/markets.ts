import { Router, type IRouter } from "express";
import { fetchTickers, fetchOhlcv, fetchOrderbook } from "../lib/exchange";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const DEFAULT_SYMBOLS = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT"];

router.get("/markets/ticker", async (req, res) => {
  const raw = (req.query["symbols"] as string | undefined) ?? "";
  const symbols = raw
    ? raw.split(",").map((s) => s.trim()).filter(Boolean)
    : DEFAULT_SYMBOLS;
  try {
    const data = await fetchTickers(symbols);
    res.json({ tickers: data });
  } catch (err) {
    logger.error({ err }, "ticker fetch failed");
    res.status(502).json({ error: "ticker_fetch_failed", detail: String(err) });
  }
});

router.get("/markets/ohlcv", async (req, res) => {
  const symbol = (req.query["symbol"] as string | undefined) ?? "BTC/USDT";
  const timeframe = (req.query["timeframe"] as string | undefined) ?? "15m";
  const limitStr = (req.query["limit"] as string | undefined) ?? "60";
  const limit = Math.min(Math.max(parseInt(limitStr, 10) || 60, 1), 500);
  try {
    const data = await fetchOhlcv(symbol, timeframe, limit);
    res.json({ symbol, timeframe, candles: data });
  } catch (err) {
    logger.error({ err, symbol, timeframe }, "ohlcv fetch failed");
    res.status(502).json({ error: "ohlcv_fetch_failed", detail: String(err) });
  }
});

router.get("/markets/orderbook", async (req, res) => {
  const symbol = (req.query["symbol"] as string | undefined) ?? "BTC/USDT";
  const depthStr = (req.query["depth"] as string | undefined) ?? "25";
  const depth = Math.min(Math.max(parseInt(depthStr, 10) || 25, 1), 100);
  try {
    const data = await fetchOrderbook(symbol, depth);
    res.json(data);
  } catch (err) {
    logger.error({ err, symbol }, "orderbook fetch failed");
    res.status(502).json({ error: "orderbook_fetch_failed", detail: String(err) });
  }
});

export default router;
