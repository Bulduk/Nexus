import { useEffect, useRef, useState } from "react";
import { apiGet } from "../lib/api";

export interface TickerSnapshot {
  symbol: string;
  price: number;
  change: number;
  high: number;
  low: number;
  volQuote: string;
  volume: number;
  ts: number;
}

interface TickerResponse {
  tickers: TickerSnapshot[];
}

const DEFAULT_SYMBOLS = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT"];

export function useTickers(symbols: string[] = DEFAULT_SYMBOLS, refreshMs: number = 5000) {
  const [data, setData] = useState<Record<string, TickerSnapshot>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const symbolsKey = symbols.join(",");
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;

    const tick = async () => {
      try {
        const res = await apiGet<TickerResponse>(
          `/markets/ticker?symbols=${encodeURIComponent(symbolsKey)}`,
        );
        if (cancelled) return;
        const map: Record<string, TickerSnapshot> = {};
        for (const t of res.tickers) map[t.symbol] = t;
        setData(map);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void tick();
    const i = setInterval(tick, refreshMs);
    return () => {
      cancelled = true;
      mounted.current = false;
      clearInterval(i);
    };
  }, [symbolsKey, refreshMs]);

  return { data, loading, error };
}
