import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import healthRouter from "./health";
import meRouter from "./me";
import vaultRouter from "./vault";
import billingRouter from "./billing";
import marketsRouter from "./markets";
import chatRouter from "./chat";
import agentsRouter from "./agents";
import signalsRouter from "./signals";
import tradeRouter from "./trade";
import adminRouter from "./admin";
import intentRouter from "./intent";
import riskRouter from "./risk";
import ledgerRouter from "./ledger";
import strategyRouter from "./strategy";
import newsRouter from "./news";
import predictionRouter from "./prediction";
import watchlistRouter from "./watchlist";
import councilRouter from "./council";

const router: IRouter = Router();

// ─── Public routes (no auth) ──────────────────────────────────────────────
router.use(healthRouter);
router.use(marketsRouter);
router.use(newsRouter);

// ─── Authenticated routes (lazy user upsert + 7-day FREE trial) ──────────
router.use(meRouter);
router.use(billingRouter);
router.use(requireAuth, vaultRouter);
router.use(requireAuth, chatRouter);
router.use(requireAuth, agentsRouter);
router.use(requireAuth, signalsRouter);
router.use(requireAuth, tradeRouter);
router.use(requireAuth, adminRouter);
router.use(requireAuth, intentRouter);
router.use(requireAuth, riskRouter);
router.use(requireAuth, ledgerRouter);
router.use(requireAuth, strategyRouter);
router.use(requireAuth, predictionRouter);
router.use(requireAuth, watchlistRouter);
router.use(requireAuth, councilRouter);

export default router;
