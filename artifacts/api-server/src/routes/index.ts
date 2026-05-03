import { Router, type IRouter } from "express";
import healthRouter from "./health";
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

router.use(healthRouter);
router.use(marketsRouter);
router.use(chatRouter);
router.use(agentsRouter);
router.use(signalsRouter);
router.use(tradeRouter);
router.use(adminRouter);
router.use(intentRouter);
router.use(riskRouter);
router.use(ledgerRouter);
router.use(strategyRouter);
router.use(newsRouter);
router.use(predictionRouter);
router.use(watchlistRouter);
router.use(councilRouter);

export default router;
