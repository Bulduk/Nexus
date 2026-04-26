import { Router, type IRouter } from "express";
import healthRouter from "./health";
import marketsRouter from "./markets";
import chatRouter from "./chat";
import agentsRouter from "./agents";
import signalsRouter from "./signals";
import tradeRouter from "./trade";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(marketsRouter);
router.use(chatRouter);
router.use(agentsRouter);
router.use(signalsRouter);
router.use(tradeRouter);
router.use(adminRouter);

export default router;
