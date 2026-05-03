import { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, RefreshCw, CheckCircle, XCircle, Eye, EyeOff } from "lucide-react";
import { apiGet, apiPost } from "../lib/api";
import { clsx } from "clsx";

interface WatchlistSymbol {
  id: number;
  symbol: string;
  base: string;
  quote: string;
  exchange: string;
  enabled: boolean;
  tags: string[];
  addedBy: string;
  createdAt: string;
}

interface AddResult {
  ok: boolean;
  symbol?: WatchlistSymbol;
  verified?: boolean;
  message?: string;
  error?: string;
}

export default function WatchlistPanel() {
  const [symbols, setSymbols] = useState<WatchlistSymbol[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [lastResult, setLastResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ symbols: WatchlistSymbol[] }>("/watchlist");
      setSymbols(data.symbols);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleAdd = async () => {
    const sym = input.trim();
    if (!sym || adding) return;
    setAdding(true);
    setLastResult(null);
    try {
      const res = await apiPost<AddResult>("/watchlist", { symbol: sym });
      setLastResult({ ok: res.ok, message: res.message ?? (res.error ?? "Eklendi") });
      if (res.ok) {
        setInput("");
        await load();
      }
    } catch (err) {
      setLastResult({ ok: false, message: String(err) });
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (symbol: string) => {
    setDeleting(symbol);
    try {
      await fetch(`/api/watchlist/${encodeURIComponent(symbol)}`, { method: "DELETE" });
      setSymbols((prev) => prev.filter((s) => s.symbol !== symbol));
    } catch {
      // ignore
    } finally {
      setDeleting(null);
    }
  };

  const handleToggle = async (symbol: string, enabled: boolean) => {
    try {
      await fetch(`/api/watchlist/${encodeURIComponent(symbol)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
      });
      setSymbols((prev) =>
        prev.map((s) => (s.symbol === symbol ? { ...s, enabled: !enabled } : s)),
      );
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full" style={{ background: "var(--color-bg)" }}>
      <div
        className="p-4 md:p-6 border-b shrink-0"
        style={{ borderColor: "var(--color-border)", background: "var(--color-sidebar)" }}
      >
        <div className="flex items-center justify-between mb-1">
          <h2
            className="text-base md:text-lg font-bold font-['Syne']"
            style={{ color: "var(--color-text)" }}
          >
            Watchlist
          </h2>
          <button
            onClick={load}
            disabled={loading}
            className="p-1.5 rounded-lg transition-colors"
            style={{ color: "var(--color-muted)" }}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
        <p className="text-[10px] font-mono" style={{ color: "var(--color-muted)" }}>
          Takip listesi — dinamik coin ekle, sistem otomatik tarar
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-4">
        {/* Add coin */}
        <div
          className="rounded-xl p-4 border"
          style={{ background: "var(--color-surface)", borderColor: "var(--color-border)" }}
        >
          <p className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: "var(--color-muted)" }}>
            Coin Ekle
          </p>
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              placeholder="BTC, PEPE, AVAX/USDT..."
              disabled={adding}
              className="flex-1 rounded-lg px-3 py-2 text-sm font-mono outline-none border transition-colors"
              style={{
                background: "var(--color-bg)",
                borderColor: "var(--color-border)",
                color: "var(--color-text)",
              }}
            />
            <button
              onClick={handleAdd}
              disabled={adding || !input.trim()}
              className="px-4 py-2 rounded-lg font-mono text-xs font-bold flex items-center gap-2 transition-all border"
              style={{
                background: "var(--color-accent-bg)",
                borderColor: "var(--color-accent)",
                color: "var(--color-accent)",
                opacity: adding || !input.trim() ? 0.5 : 1,
              }}
            >
              {adding ? (
                <RefreshCw size={12} className="animate-spin" />
              ) : (
                <Plus size={12} />
              )}
              Ekle
            </button>
          </div>
          {lastResult && (
            <div
              className="mt-2 flex items-center gap-2 text-xs font-mono"
              style={{ color: lastResult.ok ? "var(--color-accent)" : "#FF4D6D" }}
            >
              {lastResult.ok ? <CheckCircle size={12} /> : <XCircle size={12} />}
              {lastResult.message}
            </div>
          )}
          <p className="text-[9px] font-mono mt-2" style={{ color: "var(--color-muted)" }}>
            Örnekler: PEPE · AVAX · BNB/USDT · ETHBTC · ARB
          </p>
        </div>

        {/* Symbols list */}
        <div
          className="rounded-xl border overflow-hidden"
          style={{ borderColor: "var(--color-border)" }}
        >
          <div
            className="px-4 py-2 border-b flex items-center justify-between"
            style={{ background: "var(--color-surface)", borderColor: "var(--color-border)" }}
          >
            <span className="text-[10px] font-mono uppercase tracking-wider" style={{ color: "var(--color-muted)" }}>
              {symbols.length} Sembol
            </span>
            <span className="text-[10px] font-mono" style={{ color: "var(--color-muted)" }}>
              {symbols.filter((s) => s.enabled).length} aktif
            </span>
          </div>

          {loading ? (
            <div className="p-8 flex justify-center">
              <RefreshCw size={16} className="animate-spin" style={{ color: "var(--color-muted)" }} />
            </div>
          ) : symbols.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono" style={{ color: "var(--color-muted)" }}>
              Henüz sembol yok
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--color-border)" }}>
              {symbols.map((sym) => (
                <div
                  key={sym.id}
                  className={clsx(
                    "flex items-center gap-3 px-4 py-3 transition-colors",
                    !sym.enabled && "opacity-40",
                  )}
                  style={{ background: "var(--color-bg)" }}
                >
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-[10px]"
                    style={{ background: "var(--color-accent-bg)", color: "var(--color-accent)" }}
                  >
                    {sym.base.slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold font-mono" style={{ color: "var(--color-text)" }}>
                      {sym.symbol}
                    </div>
                    <div className="text-[9px] font-mono" style={{ color: "var(--color-muted)" }}>
                      {sym.exchange} · {sym.addedBy}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleToggle(sym.symbol, sym.enabled)}
                      className="p-1.5 rounded-lg transition-colors"
                      style={{ color: sym.enabled ? "var(--color-accent)" : "var(--color-muted)" }}
                      title={sym.enabled ? "Devre dışı bırak" : "Etkinleştir"}
                    >
                      {sym.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      onClick={() => handleDelete(sym.symbol)}
                      disabled={deleting === sym.symbol}
                      className="p-1.5 rounded-lg transition-colors"
                      style={{ color: "#FF4D6D", opacity: deleting === sym.symbol ? 0.5 : 1 }}
                      title="Sil"
                    >
                      {deleting === sym.symbol ? (
                        <RefreshCw size={12} className="animate-spin" />
                      ) : (
                        <Trash2 size={12} />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div
          className="rounded-xl p-4 border text-[10px] font-mono leading-relaxed"
          style={{
            background: "var(--color-surface)",
            borderColor: "var(--color-border)",
            color: "var(--color-muted)",
          }}
        >
          <p className="font-bold mb-1" style={{ color: "var(--color-text)" }}>Nasıl çalışır?</p>
          <p>Watchlist'e eklediğiniz her sembol signal engine'e otomatik dahil edilir.</p>
          <p className="mt-1">• Sadece sembol adı yeterli: "PEPE" → "PEPE/USDT" otomatik normalize edilir</p>
          <p>• Binance'da doğrulanır — hatalı semboller uyarıyla eklenir</p>
          <p>• Deaktif (göz ikonu) sinyal üretimini durdurur ama listede kalır</p>
        </div>
      </div>
    </div>
  );
}
