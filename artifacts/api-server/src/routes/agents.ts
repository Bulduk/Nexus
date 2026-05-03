import { Router, type IRouter } from "express";

const router: IRouter = Router();

interface AgentConfig {
  id: string;
  name: string;
  source: string;
  role: string;
  model: string;
  prompt: string;
  enabled: boolean;
  risk_level: string;
  confidence_threshold: number;
  capabilities: string[];
  api_endpoint?: string;
  repo_url?: string;
}

const coreAgents: AgentConfig[] = [
  {
    id: "openclaw",
    name: "OpenClaw",
    source: "core",
    role: "executor",
    model: "claude-sonnet-4-20250514",
    prompt: "Execution routing & order management",
    enabled: true,
    risk_level: "medium",
    confidence_threshold: 70,
    capabilities: ["order_routing", "position_management"],
  },
  {
    id: "mirofish",
    name: "Mirofish",
    source: "core",
    role: "signal",
    model: "claude-sonnet-4-20250514",
    prompt: "Multi-timeframe signal generation",
    enabled: true,
    risk_level: "medium",
    confidence_threshold: 70,
    capabilities: ["momentum", "structure", "divergence"],
  },
  {
    id: "betafish",
    name: "Betafish",
    source: "core",
    role: "arbitrage",
    model: "claude-sonnet-4-20250514",
    prompt: "Cross-exchange arbitrage scanning",
    enabled: true,
    risk_level: "medium",
    confidence_threshold: 70,
    capabilities: ["arbitrage", "funding_rate"],
  },
  {
    id: "onyx",
    name: "Onyx",
    source: "core",
    role: "research",
    model: "claude-sonnet-4-20250514",
    prompt: "Market research, news & sentiment",
    enabled: true,
    risk_level: "high",
    confidence_threshold: 70,
    capabilities: ["sentiment", "news", "research"],
  },
];

const installedAgents = new Map<string, AgentConfig>();
coreAgents.forEach((a) => installedAgents.set(a.id, a));

// ── In-memory config overrides (persist for process lifetime) ──────────────
const agentConfigOverrides: Record<string, Partial<AgentConfig>> = {};

/** Returns the effective model for a given agent — used by AI route handlers */
export function getAgentModel(agentId: string, fallback = "claude-sonnet-4-20250514"): string {
  return (
    agentConfigOverrides[agentId]?.model ??
    installedAgents.get(agentId)?.model ??
    fallback
  );
}

// ── ROUTES ────────────────────────────────────────────────────────────────

router.get("/agents", (_req, res) => {
  res.json(Array.from(installedAgents.values()));
});

/** GET /api/agents/config — return current config for all core agents */
router.get("/agents/config", (_req, res) => {
  const agents = Array.from(installedAgents.values()).map((a) => ({
    ...a,
    ...(agentConfigOverrides[a.id] ?? {}),
  }));
  res.json({ agents });
});

/** POST /api/agents/config — update model / flags for a single agent */
router.post("/agents/config", (req, res) => {
  const {
    agentId,
    model,
    enabled,
    delegation,
    memory,
    backtesting,
    tasks,
  } = req.body ?? {};

  if (!agentId || typeof agentId !== "string") {
    res.status(400).json({ error: "agentId (string) required" });
    return;
  }

  const base = installedAgents.get(agentId);
  if (!base) {
    res.status(404).json({ error: `Agent '${agentId}' not found` });
    return;
  }

  const patch: Partial<AgentConfig & { delegation?: boolean; memory?: boolean; backtesting?: boolean; tasks?: Record<string, boolean> }> = {};
  if (model    !== undefined) patch.model   = String(model);
  if (enabled  !== undefined) patch.enabled = Boolean(enabled);
  // store extra fields in the override as-is (delegation/memory/backtesting/tasks are UI-only)
  if (delegation  !== undefined) (patch as any).delegation  = Boolean(delegation);
  if (memory      !== undefined) (patch as any).memory      = Boolean(memory);
  if (backtesting !== undefined) (patch as any).backtesting = Boolean(backtesting);
  if (tasks       !== undefined) (patch as any).tasks       = tasks;

  agentConfigOverrides[agentId] = {
    ...(agentConfigOverrides[agentId] ?? {}),
    ...patch,
  };

  const updated = { ...base, ...agentConfigOverrides[agentId] };
  req.log.info({ agentId, patch }, "agent config updated");
  res.json({ agent: updated });
});

router.post("/agents/add/repo", async (req, res) => {
  const {
    repo_url = "",
    name = "",
    role = "worker",
    confidence_threshold = 85,
    target_agent,
    preflight_only,
  } = req.body ?? {};

  const lowerUrl = String(repo_url).toLowerCase();
  const isModel =
    lowerUrl.includes("model") ||
    lowerUrl.includes("nim") ||
    lowerUrl.includes("vllm") ||
    lowerUrl.includes("llama") ||
    lowerUrl.includes("deepseek");
  const isTool =
    lowerUrl.includes("tool") ||
    lowerUrl.includes("plugin") ||
    lowerUrl.includes("freqtrade");
  const repoType = isModel ? "model" : isTool ? "tool" : "agent";
  const displayType = isModel
    ? "Local Inference Resource (Model)"
    : isTool
      ? "Tool/Plugin"
      : "Autonomous Agent";

  const threshold = Number(confidence_threshold) || 85;

  if (preflight_only) {
    if (threshold < 85 && !isModel) {
      res.json({
        status: "rejected",
        analysis: `[Pre-flight Check] PolicyGuard: Güven eşiği (%85) sağlanamadı. ${displayType} manuel inceleme gerektiriyor.`,
      });
      return;
    }
    res.json({
      status: "success",
      repo_type: repoType,
      display_type: displayType,
      analysis: `[Pre-flight Check] Repo: ${displayType}. Sandbox okuma izni onaylandı. Hedef Ajan: ${target_agent || "Tümü"}.`,
    });
    return;
  }

  if (threshold < 85 && !isModel) {
    res.status(403).json({
      status: "rejected",
      reason:
        "PolicyGuard: Kurulum iptal edildi (Rollback). Minimum %85 güven sınırı aşılamadı.",
      rollback: true,
      threshold_required: 85,
      current_threshold: threshold,
    });
    return;
  }

  if (!name) {
    res.status(400).json({ status: "error", reason: "name_required" });
    return;
  }

  const id =
    String(name).toLowerCase().replace(/[^a-z0-9]/g, "_") +
    "_" +
    Math.floor(Math.random() * 1000);

  if (isModel) {
    res.json({
      status: "success",
      message: `UnifiedInstallerService: ${displayType} kaydı oluşturuldu. Endpoint admin panelinden atanmalı.`,
      entity: {
        id,
        name,
        repo_url,
        source: "local_repo",
        endpoint: "",
        assignedTo: target_agent ?? "all",
      },
      repoType,
    });
    return;
  }

  const entity: AgentConfig = {
    id,
    name,
    source: "plugin",
    role,
    model: "custom",
    prompt: `Orchestrated repo: ${repo_url}`,
    enabled: true,
    risk_level: "medium",
    confidence_threshold: threshold,
    capabilities: ["multi-agent-automation"],
    repo_url,
  };
  installedAgents.set(id, entity);

  res.json({
    status: "success",
    message: `UnifiedInstallerService: ${displayType} kaydedildi.`,
    entity,
    repoType,
  });
});

export default router;
