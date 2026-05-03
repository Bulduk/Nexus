import { Router, type IRouter } from "express";
import { runCouncil } from "../lib/council";
import { db } from "../lib/db";
import { councilVotesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";

const router: IRouter = Router();

/**
 * POST /api/council/vote
 * Body: { symbol, direction, context? }
 * 4 ajan paralel olarak oy kullanır → konsensüs karar döner
 */
router.post("/council/vote", async (req, res) => {
  const { symbol, direction, context = {} } = req.body ?? {};

  if (!symbol || !direction) {
    res.status(400).json({
      error: "missing_fields",
      required: ["symbol", "direction"],
      hint: '{ "symbol": "BTC/USDT", "direction": "LONG", "context": { "price": 95000 } }',
    });
    return;
  }

  const dir = String(direction).toUpperCase();
  if (dir !== "LONG" && dir !== "SHORT") {
    res.status(400).json({ error: "invalid_direction", valid: ["LONG", "SHORT"] });
    return;
  }

  try {
    req.log.info({ symbol, direction: dir }, "council vote started");
    const decision = await runCouncil(
      String(symbol).toUpperCase(),
      dir as "LONG" | "SHORT",
      context as Record<string, unknown>,
    );
    res.json(decision);
  } catch (err) {
    logger.error({ err }, "council vote failed");
    res.status(502).json({ error: "council_failed", detail: String(err) });
  }
});

/**
 * GET /api/council/history?symbol=BTC/USDT&limit=20
 * Son council kararlarını listeler
 */
router.get("/council/history", async (req, res) => {
  const limit = Math.min(50, Number(req.query["limit"] ?? 20));
  try {
    const rows = await db
      .select()
      .from(councilVotesTable)
      .orderBy(desc(councilVotesTable.createdAt))
      .limit(limit * 4); // 4 agents per session

    // Group by session
    const sessions: Record<string, typeof rows> = {};
    for (const r of rows) {
      if (!sessions[r.sessionId]) sessions[r.sessionId] = [];
      sessions[r.sessionId]!.push(r);
    }

    const summaries = Object.entries(sessions)
      .slice(0, limit)
      .map(([sessionId, votes]) => {
        const approve = votes.filter((v) => v.vote === "APPROVE").length;
        const reject = votes.filter((v) => v.vote === "REJECT").length;
        const first = votes[0];
        return {
          sessionId,
          symbol: first?.symbol ?? "",
          direction: first?.direction ?? "",
          approve,
          reject,
          approved: approve > reject,
          createdAt: first?.createdAt,
          votes: votes.map((v) => ({
            agentId: v.agentId,
            vote: v.vote,
            confidence: v.confidence,
            reason: v.reason,
            model: v.model,
          })),
        };
      });

    res.json({ sessions: summaries, total: summaries.length });
  } catch (err) {
    logger.error({ err }, "council history fetch failed");
    res.status(500).json({ error: "db_error" });
  }
});

export default router;
