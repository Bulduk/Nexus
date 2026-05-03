import { useMemo, useState } from "react";
import { usePersistentStore } from "./state/persistentStore";
import { Sidebar, MobileBottomNav, MobileTopBar } from "./components/layout/Sidebar";
import { EnterpriseHeader } from "./components/layout/EnterpriseHeader";
import AdminPanel from "./components/AdminPanel";
import PortfolioPanel from "./components/PortfolioPanel";
import ControlPlane from "./components/ControlPlane";
import SignalEngine from "./components/SignalEngine";
import StrategyPanel from "./components/StrategyPanel";
import { useTickers } from "./hooks/useTickers";

const STATIC_AUDIT_SHELL = {
  version: "5.0.0",
  mode: "REAL_DATA",
  modules: {
    ccxt: { status: "OK", version: "4.5.x" },
    anthropic: { status: "OK", install: "@anthropic-ai/sdk via Replit AI" },
    crewai: { status: "EMULATED", install: "in-app orchestration" },
    fastapi: { status: "REPLACED", version: "Express 5" },
    coremem: { status: "OK", version: "localStorage persist" },
  },
  signals: {
    orderbook: { symbol: "BTC/USDT", imbalance: 0, bias: "—" },
    funding: { symbol: "BTC/USDT", rate: 0, bias: "—" },
    arbitrage: { symbol: "BTC/USDT", spread_pct: 0, opportunity: false },
    sentiment: { BTC: 0, ETH: 0, SOL: 0 },
    freqtrade: { signal: "—", confidence: 0, strategy: "n/a" },
    mirofish: {
      direction: "LONG",
      confidence: 0,
      entry: 0,
      tp: 0,
      sl: 0,
      rr: 0,
      approval: false,
    },
  },
};

export default function App() {
  const [tab, setTab] = useState("patrol");
  const { mode, activeExchange, killSwitchEngaged } = usePersistentStore();
  const { data: tickers, loading } = useTickers([
    "BTC/USDT",
    "ETH/USDT",
    "SOL/USDT",
    "BNB/USDT",
  ]);

  const auditData = useMemo(() => {
    const market: Record<
      string,
      { price: number; change: number; vol: string }
    > = {};
    for (const sym of ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT"]) {
      const t = tickers[sym];
      market[sym] = {
        price: t?.price ?? 0,
        change: t?.change ?? 0,
        vol: t?.volQuote ?? (loading ? "…" : "—"),
      };
    }
    return { ...STATIC_AUDIT_SHELL, mode: mode.toUpperCase(), market };
  }, [tickers, loading, mode]);

  // Suppress unused-var warnings for store fields — they are passed through
  // the persistent store and influence other components.
  void activeExchange;
  void killSwitchEngaged;

  return (
    <div className="flex h-[100dvh] bg-[#050505] text-white font-mono overflow-hidden">
      <Sidebar currentTab={tab} setTab={setTab} />

      <div className="flex flex-col flex-1 min-w-0">
        <MobileTopBar />
        <EnterpriseHeader audit={auditData} />

        <main className="flex-1 overflow-hidden flex flex-col relative">
          <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />

          <div
            className="relative z-10 flex-1 overflow-y-auto flex flex-col pb-16 md:pb-0"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 4rem)' }}
          >
            {tab === "patrol"   && <ControlPlane auditData={auditData} />}
            {tab === "signals"  && <SignalEngine />}
            {tab === "strategy" && <StrategyPanel />}
            {tab === "portfolio"&& <PortfolioPanel />}
            {tab === "agents"   && <AdminPanel forceSection="crewai" />}
            {tab === "trading"  && <AdminPanel forceSection="trading" />}
            {tab === "admin"    && <AdminPanel forceSection="nasa" />}
          </div>
        </main>
      </div>

      <MobileBottomNav currentTab={tab} setTab={setTab} />
    </div>
  );
}
