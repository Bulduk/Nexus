import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useColors } from "@/hooks/useColors";
import { apiGet, apiPost, type RiskStatus, type OhlcvResp } from "@/lib/api";

const SYMBOLS = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT"];

function useTicker(symbol: string) {
  return useQuery<OhlcvResp>({
    queryKey: ["ohlcv", symbol],
    queryFn: () =>
      apiGet<OhlcvResp>(
        `/markets/ohlcv?symbol=${encodeURIComponent(symbol)}&timeframe=1h&limit=2`
      ),
    refetchInterval: 6000,
    staleTime: 3000,
  });
}

function TickerCard({ symbol }: { symbol: string }) {
  const colors = useColors();
  const { data } = useTicker(symbol);
  const candles = data?.candles ?? [];
  const last = candles[candles.length - 1];
  const first = candles[0];
  const price = last?.close ?? 0;
  const change = last && first
    ? ((last.close - first.open) / first.open) * 100
    : 0;
  const isUp = change >= 0;
  const base = symbol.replace("/USDT", "");

  return (
    <View style={[styles.tickerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.tickerSymbol, { color: colors.mutedForeground }]}>{base}</Text>
      <Text style={[styles.tickerPrice, { color: colors.foreground }]}>
        {price > 0 ? `$${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: price > 1 ? 2 : 4 })}` : "—"}
      </Text>
      <Text style={[styles.tickerChange, { color: isUp ? colors.success : colors.destructive }]}>
        {price > 0 ? `${isUp ? "+" : ""}${change.toFixed(2)}%` : "—"}
      </Text>
    </View>
  );
}

function StatCard({ label, value, color, icon }: { label: string; value: string; color: string; icon: string }) {
  const colors = useColors();
  return (
    <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.statRow}>
        <Feather name={icon as "activity"} size={14} color={colors.mutedForeground} />
        <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{label}</Text>
      </View>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
    </View>
  );
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const { data: riskStatus } = useQuery<RiskStatus>({
    queryKey: ["risk-status"],
    queryFn: () => apiGet<RiskStatus>("/risk/status"),
    refetchInterval: 5000,
  });

  const killMutation = useMutation({
    mutationFn: (engaged: boolean) => apiPost<RiskStatus>("/risk/kill", { engaged }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["risk-status"] }),
  });

  const profile = riskStatus?.profile;
  const stats = riskStatus?.stats;
  const isKilled = profile?.killSwitchEngaged ?? false;
  const isArmed = profile?.liveTradingArmed ?? false;
  const pnl = stats?.realizedPnlUsd ?? 0;
  const positions = riskStatus?.open_positions ?? 0;
  const lossLeft = riskStatus?.daily_loss_remaining_usd ?? 0;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await qc.invalidateQueries();
    setRefreshing(false);
  }, [qc]);

  const toggleKill = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    killMutation.mutate(!isKilled);
  };

  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topPad + 16, paddingBottom: bottomPad + 80 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.brand, { color: colors.primary, fontFamily: "Inter_700Bold" }]}>NEXUS O.S.</Text>
          <Text style={[styles.sub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>Institutional v4.0</Text>
        </View>
        <View style={[
          styles.modeBadge,
          { backgroundColor: isKilled ? "#FF4D6D22" : isArmed ? "#00FFB222" : "#f59e0b22",
            borderColor: isKilled ? "#FF4D6D66" : isArmed ? "#00FFB266" : "#f59e0b66" }
        ]}>
          <View style={[styles.modeDot, { backgroundColor: isKilled ? colors.destructive : isArmed ? colors.primary : colors.warning }]} />
          <Text style={[styles.modeText, { color: isKilled ? colors.destructive : isArmed ? colors.primary : colors.warning, fontFamily: "Inter_600SemiBold" }]}>
            {isKilled ? "KILLED" : isArmed ? "LIVE" : "PAPER"}
          </Text>
        </View>
      </View>

      <View style={styles.tickerRow}>
        {SYMBOLS.map((sym) => <TickerCard key={sym} symbol={sym} />)}
      </View>

      <View style={styles.statsGrid}>
        <StatCard
          label="Today PnL"
          value={`${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)}`}
          color={pnl >= 0 ? colors.success : colors.destructive}
          icon="trending-up"
        />
        <StatCard label="Open Pos." value={`${positions}/${profile?.maxOpenPositions ?? 4}`} color={colors.blue} icon="layers" />
        <StatCard
          label="Loss Budget"
          value={`$${lossLeft.toFixed(2)}`}
          color={lossLeft < 20 ? colors.warning : colors.foreground}
          icon="shield"
        />
        <StatCard
          label="Gross Exp."
          value={`$${(riskStatus?.gross_exposure_usd ?? 0).toFixed(0)}`}
          color={colors.foreground}
          icon="activity"
        />
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.killBtn,
          {
            backgroundColor: isKilled ? "#FF4D6D18" : "#ffffff08",
            borderColor: isKilled ? "#FF4D6D66" : colors.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
        onPress={toggleKill}
      >
        {killMutation.isPending ? (
          <ActivityIndicator color={colors.destructive} size="small" />
        ) : (
          <>
            <Feather name="alert-octagon" size={18} color={isKilled ? "#FF4D6D" : colors.mutedForeground} />
            <Text style={[styles.killText, { color: isKilled ? "#FF4D6D" : colors.mutedForeground, fontFamily: "Inter_600SemiBold" }]}>
              {isKilled ? "KILL SWITCH ENGAGED — TAP TO RELEASE" : "ENGAGE KILL SWITCH"}
            </Text>
          </>
        )}
      </Pressable>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground, fontFamily: "Inter_600SemiBold" }]}>SYSTEM STATUS</Text>
      </View>
      <View style={[styles.statusCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {[
          ["CCXT Exchange", "KuCoin (public)", colors.success],
          ["AI Model", "claude-sonnet-4-6", colors.success],
          ["PolicyGuard", "11 checks active", colors.success],
          ["Ledger", "JSONL append-only", colors.success],
          ["Trading Mode", isArmed ? "LIVE ARMED" : "PAPER / SIM", isArmed ? colors.destructive : colors.warning],
        ].map(([label, val, color]) => (
          <View key={label as string} style={styles.statusRow}>
            <Text style={[styles.statusLabel, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{label}</Text>
            <View style={styles.statusRight}>
              <View style={[styles.statusDot, { backgroundColor: color as string }]} />
              <Text style={[styles.statusVal, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>{val}</Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { fontSize: 20, letterSpacing: 2 },
  sub: { fontSize: 11, marginTop: 2, letterSpacing: 0.5 },
  modeBadge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, borderWidth: 1 },
  modeDot: { width: 6, height: 6, borderRadius: 3 },
  modeText: { fontSize: 11, letterSpacing: 1 },
  tickerRow: { flexDirection: "row", gap: 8 },
  tickerCard: { flex: 1, borderRadius: 10, borderWidth: 1, padding: 10, gap: 2 },
  tickerSymbol: { fontSize: 9, letterSpacing: 1, fontFamily: "Inter_600SemiBold" },
  tickerPrice: { fontSize: 12, fontFamily: "Inter_700Bold" },
  tickerChange: { fontSize: 10, fontFamily: "Inter_500Medium" },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statCard: { width: "48%", borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 },
  statRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statLabel: { fontSize: 10, letterSpacing: 0.5, fontFamily: "Inter_500Medium" },
  statValue: { fontSize: 20, fontFamily: "Inter_700Bold" },
  killBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 12, borderWidth: 1, paddingVertical: 16 },
  killText: { fontSize: 12, letterSpacing: 0.5 },
  sectionHeader: { paddingTop: 8 },
  sectionTitle: { fontSize: 10, letterSpacing: 1.5 },
  statusCard: { borderRadius: 12, borderWidth: 1, overflow: "hidden" },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.07)" },
  statusLabel: { fontSize: 13 },
  statusRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusVal: { fontSize: 13 },
});
