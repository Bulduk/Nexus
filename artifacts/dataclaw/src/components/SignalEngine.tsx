import { useEffect, useState } from "react";
import { Target, Activity } from "lucide-react";
import { clsx } from "clsx";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { apiGet, apiSseUrl } from "../lib/api";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
interface OhlcvResponse {
  symbol: string;
  timeframe: string;
  candles: Candle[];
}
interface OrderbookResp {
  symbol: string;
  bidWall: number;
  askWall: number;
  imbalance: number;
  spreadPct: number;
  topBid: number;
  topAsk: number;
}
interface SseSignal {
  source: string;
  symbol: string;
  direction: "LONG" | "SHORT";
  confidence: number;
  reason: string;
  price: number;
  imbalance: number;
  spread_pct: number;
  timestamp: string;
}

interface SignalRow {
  id: string;
  type: "momentum" | "orderflow" | "volatility";
  asset: string;
  conf: number;
  desc: string;
  agent: string;
}

const TIMEFRAMES = ["5m", "15m", "1h", "4h"];
const SYMBOLS = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT"];

function classify(reason: string): SignalRow["type"] {
  const r = reason.toLowerCase();
  if (r.includes("orderbook") || r.includes("imbalance") || r.includes("derinlik"))
    return "orderflow";
  if (r.includes("momentum") || r.includes("kırılım") || r.includes("structure"))
    return "momentum";
  return "volatility";
}

export default function SignalEngine() {
  const [symbol, setSymbol] = useState<string>("BTC/USDT");
  const [timeframe, setTimeframe] = useState<string>("15m");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [book, setBook] = useState<OrderbookResp | null>(null);
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // OHLCV polling
  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        const res = await apiGet<OhlcvResponse>(
          `/markets/ohlcv?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&limit=60`,
        );
        if (!cancelled) {
          setCandles(res.candles);
          setError(null);
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchData();
    const i = setInterval(fetchData, 15_000);
    return () => {
      cancelled = true;
      clearInterval(i);
    };
  }, [symbol, timeframe]);

  // Orderbook polling
  useEffect(() => {
    let cancelled = false;
    const fetchBook = async () => {
      try {
        const res = await apiGet<OrderbookResp>(
          `/markets/orderbook?symbol=${encodeURIComponent(symbol)}&depth=25`,
        );
        if (!cancelled) setBook(res);
      } catch {
        // best-effort
      }
    };
    void fetchBook();
    const i = setInterval(fetchBook, 6_000);
    return () => {
      cancelled = true;
      clearInterval(i);
    };
  }, [symbol]);

  // Signal SSE
  useEffect(() => {
    const sse = new EventSource(apiSseUrl("/signals/stream"));
    sse.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as
          | (SseSignal & { type: "signal" })
          | { type: "handshake" };
        if (payload.type !== "signal") return;
        const sig: SignalRow = {
          id: `${payload.timestamp}-${payload.symbol}`,
          type: classify(payload.reason),
          asset: payload.symbol,
          conf: payload.confidence,
          desc: `${payload.reason} · entry ${payload.price.toFixed(2)} · imbalance ${payload.imbalance.toFixed(1)}%`,
          agent: payload.source,
        };
        setSignals((prev) => [sig, ...prev].slice(0, 20));
      } catch {
        // ignore
      }
    };
    sse.onerror = () => {
      // EventSource auto-reconnects; nothing to do.
    };
    return () => sse.close();
  }, []);

  const chartData = candles.map((c) => ({
    time: new Date(c.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    price: c.close,
  }));
  const last = candles[candles.length - 1];
  const first = candles[0];
  const change =
    last && first ? ((last.close - first.open) / first.open) * 100 : 0;

  return (
    <div className="flex-1 flex flex-col h-full bg-[#050505] relative z-10 overflow-hidden">
      <div className="p-3 md:p-6 border-b border-white/5 shrink-0 bg-black/40 backdrop-blur-md flex flex-col md:flex-row md:items-center md:justify-between gap-2 md:gap-4">
        <div className="min-w-0">
          <h2 className="text-base md:text-lg font-bold text-white flex items-center gap-2 font-['Syne']">
            <Activity size={16} className="text-[#00FFB2] shrink-0" />
            Signal Engine
          </h2>
          <p className="text-[10px] md:text-xs text-gray-500 font-mono mt-0.5 md:mt-1 truncate">
            Canlı CCXT (KuCoin) · Çoklu-timeframe sinyal akışı
          </p>
        </div>
        <div className="flex gap-2 items-center overflow-x-auto no-scrollbar -mx-3 px-3 md:mx-0 md:px-0">
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="bg-black/40 border border-white/10 rounded px-2.5 md:px-3 py-1.5 text-[11px] md:text-xs font-mono text-white shrink-0"
          >
            {SYMBOLS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className="flex gap-1 shrink-0">
            {TIMEFRAMES.map((t) => (
              <button
                key={t}
                onClick={() => setTimeframe(t)}
                className={clsx(
                  "px-2 py-1 rounded text-[10px] font-mono",
                  t === timeframe
                    ? "bg-[#00FFB2]/15 text-[#00FFB2] border border-[#00FFB2]/30"
                    : "bg-white/5 text-gray-400 border border-white/10",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 md:p-6 font-mono">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
          <div className="lg:col-span-2 flex flex-col gap-4 md:gap-6">
            <div className="bg-white/5 border border-white/10 rounded-xl p-3 md:p-5 flex flex-col h-[280px] md:h-[400px]">
              <div className="flex justify-between items-center mb-4 md:mb-6 gap-2 flex-wrap">
                <div className="flex items-center gap-2 md:gap-3 min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">{symbol}</h3>
                  <span className="text-[10px] bg-[#00FFB2]/20 text-[#00FFB2] px-2 py-0.5 rounded">
                    KuCoin
                  </span>
                  <span className="text-[10px] bg-white/10 text-gray-300 px-2 py-0.5 rounded">
                    {timeframe}
                  </span>
                </div>
                <div className="flex gap-3">
                  <span
                    className={clsx(
                      "text-xs font-bold",
                      change >= 0 ? "text-[#00FFB2]" : "text-[#FF4D6D]",
                    )}
                  >
                    {change >= 0 ? "+" : ""}
                    {change.toFixed(2)}%
                  </span>
                  <span className="text-xs text-gray-400">
                    Last: {last ? last.close.toFixed(2) : "—"}
                  </span>
                </div>
              </div>
              <div className="flex-1 min-h-0">
                {error && (
                  <div className="text-[#FF4D6D] text-xs">{error}</div>
                )}
                {!error && (loading || chartData.length === 0) && (
                  <div className="text-gray-500 text-xs">Veri çekiliyor…</div>
                )}
                {!error && chartData.length > 0 && (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <XAxis
                        dataKey="time"
                        stroke="#333"
                        fontSize={10}
                        tickMargin={10}
                      />
                      <YAxis
                        stroke="#333"
                        fontSize={10}
                        domain={["auto", "auto"]}
                        tickFormatter={(v) => `${Number(v).toFixed(0)}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#111",
                          borderColor: "#333",
                          fontSize: "10px",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="price"
                        stroke="#00FFB2"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3 md:p-5">
              <h3 className="text-xs font-bold text-gray-400 uppercase mb-3 md:mb-4 tracking-wider">
                Orderbook & Flow ({symbol})
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
                <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                  <div className="text-[9px] text-gray-500 mb-1">Imbalance</div>
                  <div
                    className={clsx(
                      "text-sm font-bold",
                      (book?.imbalance ?? 0) >= 0
                        ? "text-[#00FFB2]"
                        : "text-[#FF4D6D]",
                    )}
                  >
                    {book ? `${book.imbalance.toFixed(2)}%` : "…"}
                  </div>
                </div>
                <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                  <div className="text-[9px] text-gray-500 mb-1">Spread</div>
                  <div className="text-sm text-white font-bold">
                    {book ? `${book.spreadPct.toFixed(4)}%` : "…"}
                  </div>
                </div>
                <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                  <div className="text-[9px] text-gray-500 mb-1">Bid Wall</div>
                  <div className="text-sm text-[#00FFB2] font-bold">
                    {book ? book.bidWall.toFixed(2) : "…"}
                  </div>
                </div>
                <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                  <div className="text-[9px] text-gray-500 mb-1">Ask Wall</div>
                  <div className="text-sm text-[#FF4D6D] font-bold">
                    {book ? book.askWall.toFixed(2) : "…"}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 md:gap-6">
            <div className="bg-white/5 border border-white/10 rounded-xl p-3 md:p-5 flex-1 flex flex-col min-h-[300px] md:min-h-0">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                  <Target size={14} />
                  Live Agent Detections
                </h3>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00FFB2] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00FFB2]"></span>
                </span>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col gap-3 pr-2">
                {signals.length === 0 && (
                  <div className="text-gray-500 text-[11px] italic">
                    Sinyal akışı bekleniyor… (ilk olay ~8s içinde)
                  </div>
                )}
                {signals.map((s) => (
                  <div
                    key={s.id}
                    className="bg-black/40 border border-white/5 rounded-lg p-4 hover:border-[#00FFB2]/30 transition-colors"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex gap-2 items-center">
                        <span
                          className={clsx(
                            "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase",
                            s.type === "momentum"
                              ? "bg-blue-500/20 text-blue-400"
                              : s.type === "orderflow"
                                ? "bg-purple-500/20 text-purple-400"
                                : "bg-amber-500/20 text-amber-400",
                          )}
                        >
                          {s.type}
                        </span>
                        <span className="text-xs text-white font-bold">
                          {s.asset}
                        </span>
                        <span className="text-[9px] text-gray-500 uppercase">
                          {s.agent}
                        </span>
                      </div>
                      <span
                        className={clsx(
                          "text-xs font-bold",
                          s.conf > 80 ? "text-[#00FFB2]" : "text-amber-400",
                        )}
                      >
                        {s.conf}% CONF
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-400 leading-relaxed">
                      {s.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
