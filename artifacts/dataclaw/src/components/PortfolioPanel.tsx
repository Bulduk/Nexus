import { useEffect } from "react";
import { useSimEngine } from "../state/simEngine";
import { BarChart2 } from "lucide-react";
import { clsx } from "clsx";
import { useTickers } from "../hooks/useTickers";
import { usePersistentStore } from "../state/persistentStore";

const TRACKED = ["BTC/USDT", "ETH/USDT", "SOL/USDT"];

export default function PortfolioPanel() {
  const { mode } = usePersistentStore();
  const { balance, positions, history, openPosition, closePosition, updatePrices } =
    useSimEngine();
  const { data: tickers, loading } = useTickers(TRACKED, 4000);

  // Push real prices into the simulation engine on every poll.
  useEffect(() => {
    const map: Record<string, number> = {};
    for (const sym of TRACKED) {
      const t = tickers[sym];
      if (t?.price) map[sym] = t.price;
    }
    if (Object.keys(map).length > 0) updatePrices(map);
  }, [tickers, updatePrices]);

  const priceFor = (sym: string) => tickers[sym]?.price ?? 0;
  const totalUnrealizedPnl = positions.reduce((acc, p) => acc + p.pnl, 0);

  const handleSimulateOrder = (side: "LONG" | "SHORT", symbol: string) => {
    const px = priceFor(symbol);
    if (!px) return;
    const qty = symbol === "BTC/USDT" ? 0.05 : symbol === "ETH/USDT" ? 1 : 10;
    openPosition("patron", symbol, side, qty, px, 5);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#050505] relative z-10 overflow-hidden text-white font-mono">
      <div className="p-3 md:p-6 border-b border-white/5 shrink-0 bg-black/40 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base md:text-lg font-bold text-white flex items-center gap-2 font-['Syne']">
            <BarChart2 size={16} className="text-[#00FFB2] shrink-0" />
            Execution Engine
          </h2>
          <p className="text-[10px] md:text-xs text-gray-500 font-mono mt-0.5 md:mt-1 truncate">
            Canlı CCXT · Paper trading
            {mode === "live" && (
              <span className="ml-1 text-[#FF4D6D]">· LIVE</span>
            )}
          </p>
        </div>
        <div className="bg-white/5 border border-white/10 rounded-lg px-2.5 md:px-4 py-1.5 md:py-2 flex items-center gap-2 md:gap-3 shrink-0">
          <span
            className={clsx(
              "w-2 h-2 rounded-full animate-pulse",
              loading
                ? "bg-amber-400 shadow-[0_0_8px_#F59E0B]"
                : "bg-[#00FFB2] shadow-[0_0_8px_#00FFB2]",
            )}
          />
          <div className="flex flex-col">
            <span className="text-[8px] md:text-[9px] text-[#00FFB2] font-mono uppercase">
              Engine
            </span>
            <span className="text-xs md:text-sm font-bold text-white leading-none mt-0.5">
              {loading ? "SYNC" : "LIVE FEED"}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 md:p-6 flex flex-col gap-4 md:gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-6">
          <div className="bg-white/5 border border-white/10 p-3 md:p-5 rounded-xl">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 md:mb-2">
              Simulated Equity
            </div>
            <div className="text-xl md:text-3xl font-bold font-sans">
              $
              {(balance + totalUnrealizedPnl).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          </div>
          <div className="bg-white/5 border border-white/10 p-3 md:p-5 rounded-xl">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 md:mb-2">
              Unrealized PnL
            </div>
            <div
              className={clsx(
                "text-xl md:text-3xl font-bold font-sans",
                totalUnrealizedPnl >= 0 ? "text-[#00FFB2]" : "text-[#FF4D6D]",
              )}
            >
              {totalUnrealizedPnl >= 0 ? "+" : ""}$
              {totalUnrealizedPnl.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          </div>
          <div className="bg-white/5 border border-white/10 p-3 md:p-5 rounded-xl">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 md:mb-2">
              Open Positions
            </div>
            <div className="text-xl md:text-3xl font-bold font-sans text-blue-400">
              {positions.length}
            </div>
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-xl p-3 md:p-5">
          <h3 className="text-xs font-bold text-gray-400 uppercase mb-3 md:mb-4 tracking-wider">
            Hızlı Paper Emir
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
            {TRACKED.map((sym) => {
              const t = tickers[sym];
              return (
                <div
                  key={sym}
                  className="bg-black/30 border border-white/10 rounded-lg p-3 flex flex-col gap-2"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold">{sym}</span>
                    <span className="text-xs text-white">
                      ${t?.price ? t.price.toFixed(2) : "…"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleSimulateOrder("LONG", sym)}
                      className="flex-1 py-1.5 bg-[#00FFB2]/10 hover:bg-[#00FFB2]/20 border border-[#00FFB2]/30 text-[#00FFB2] rounded text-[10px] font-bold uppercase"
                    >
                      LONG 5x
                    </button>
                    <button
                      onClick={() => handleSimulateOrder("SHORT", sym)}
                      className="flex-1 py-1.5 bg-[#FF4D6D]/10 hover:bg-[#FF4D6D]/20 border border-[#FF4D6D]/30 text-[#FF4D6D] rounded text-[10px] font-bold uppercase"
                    >
                      SHORT 5x
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-xl flex-1 flex flex-col overflow-hidden min-h-[260px]">
          <div className="p-3 md:p-4 border-b border-white/10 flex justify-between items-center bg-black/40">
            <h3 className="text-sm font-bold text-gray-300">Active Positions</h3>
          </div>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-xs text-left min-w-[720px]">
              <thead className="bg-[#0A0C14] sticky top-0 z-10 border-b border-white/5">
                <tr>
                  <th className="p-4 font-normal text-gray-500 uppercase">Agent</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Pair</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Side</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Size</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Avg Entry</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Mark</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">PnL (ROE)</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {positions.map((p) => (
                  <tr key={p.id} className="hover:bg-white/5 transition-colors">
                    <td className="p-4 font-bold text-gray-300 capitalize">{p.agentId}</td>
                    <td className="p-4 font-bold">{p.symbol}</td>
                    <td className="p-4">
                      <span
                        className={clsx(
                          "px-2 py-1 rounded text-[10px] font-bold",
                          p.side === "LONG"
                            ? "bg-[#00FFB2]/20 text-[#00FFB2]"
                            : "bg-[#FF4D6D]/20 text-[#FF4D6D]",
                        )}
                      >
                        {p.side} {p.leverage}x
                      </span>
                    </td>
                    <td className="p-4 text-gray-400">{p.size.toFixed(4)}</td>
                    <td className="p-4 font-sans">${p.entryPrice.toFixed(2)}</td>
                    <td className="p-4 font-sans">${p.markPrice.toFixed(2)}</td>
                    <td
                      className={clsx(
                        "p-4 font-bold font-sans",
                        p.pnl >= 0 ? "text-[#00FFB2]" : "text-[#FF4D6D]",
                      )}
                    >
                      {p.pnl >= 0 ? "+" : ""}${p.pnl.toFixed(2)} (
                      {p.pnlPercent.toFixed(2)}%)
                    </td>
                    <td className="p-4">
                      <button
                        onClick={() => closePosition(p.id, priceFor(p.symbol))}
                        className="px-3 py-1.5 bg-white/5 hover:bg-[#FF4D6D]/10 border border-white/10 hover:border-[#FF4D6D]/30 text-gray-400 hover:text-[#FF4D6D] rounded text-[10px] transition-colors"
                      >
                        MARKET CLOSE
                      </button>
                    </td>
                  </tr>
                ))}
                {positions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-gray-500 italic">
                      Açık pozisyon yok. Yukarıdaki hızlı emirleri kullan veya bir
                      ajanı tetikle.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-xl flex-1 flex flex-col overflow-hidden min-h-[180px]">
          <div className="p-3 md:p-4 border-b border-white/10 flex justify-between items-center bg-black/40">
            <h3 className="text-sm font-bold text-gray-300">Closed Trades</h3>
          </div>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-xs text-left opacity-80 min-w-[640px]">
              <thead className="bg-[#0A0C14] sticky top-0 z-10 border-b border-white/5">
                <tr>
                  <th className="p-4 font-normal text-gray-500 uppercase">Agent</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Pair</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Side</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Entry</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">Exit</th>
                  <th className="p-4 font-normal text-gray-500 uppercase">PnL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {history.map((p) => (
                  <tr key={p.id}>
                    <td className="p-4 text-gray-400 capitalize">{p.agentId}</td>
                    <td className="p-4 text-gray-300">{p.symbol}</td>
                    <td className="p-4">
                      <span
                        className={clsx(
                          p.side === "LONG" ? "text-[#00FFB2]" : "text-[#FF4D6D]",
                        )}
                      >
                        {p.side}
                      </span>
                    </td>
                    <td className="p-4 font-sans text-gray-400">
                      ${p.entryPrice.toFixed(2)}
                    </td>
                    <td className="p-4 font-sans text-gray-400">
                      ${p.markPrice.toFixed(2)}
                    </td>
                    <td
                      className={clsx(
                        "p-4 font-bold font-sans",
                        p.pnl >= 0 ? "text-[#00FFB2]" : "text-[#FF4D6D]",
                      )}
                    >
                      {p.pnl >= 0 ? "+" : ""}${p.pnl.toFixed(2)}
                    </td>
                  </tr>
                ))}
                {history.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-500 italic">
                      Bu oturumda kapanmış işlem yok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
