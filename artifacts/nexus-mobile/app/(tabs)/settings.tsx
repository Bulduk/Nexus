import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useColors } from "@/hooks/useColors";
import { apiGet, apiPost, type RiskStatus, type RiskProfile } from "@/lib/api";
import AgentChatSheet from "@/components/AgentChatSheet";

interface FieldDef {
  key: keyof RiskProfile;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

const FIELDS: FieldDef[] = [
  { key: "maxLeverage", label: "Max Leverage", unit: "x", min: 1, max: 20, step: 1 },
  { key: "maxPositionSizeUsd", label: "Max Position Size", unit: " USD", min: 10, max: 50000, step: 50 },
  { key: "maxGrossExposureUsd", label: "Max Gross Exposure", unit: " USD", min: 50, max: 500000, step: 100 },
  { key: "maxOpenPositions", label: "Max Open Positions", unit: "", min: 1, max: 50, step: 1 },
  { key: "dailyLossLimitUsd", label: "Daily Loss Limit", unit: " USD", min: 5, max: 50000, step: 5 },
  { key: "maxDrawdownPct", label: "Max Drawdown", unit: "%", min: 1, max: 100, step: 0.5 },
  { key: "minConfidenceCore", label: "Min Confidence (core)", unit: "%", min: 50, max: 100, step: 1 },
  { key: "minConfidenceExternal", label: "Min Confidence (ext)", unit: "%", min: 60, max: 100, step: 1 },
  { key: "cooldownSecPerSymbol", label: "Cooldown / symbol", unit: "s", min: 0, max: 3600, step: 5 },
  { key: "maxAtrPct", label: "Max ATR%", unit: "%", min: 0.5, max: 20, step: 0.1 },
];

function StepRow({ field, value, onChange }: { field: FieldDef; value: number; onChange: (v: number) => void }) {
  const colors = useColors();
  const formatted = Number.isInteger(field.step) ? value.toString() : value.toFixed(1);

  const step = (dir: 1 | -1) => {
    Haptics.selectionAsync();
    const next = Math.min(field.max, Math.max(field.min, parseFloat((value + dir * field.step).toFixed(4))));
    onChange(next);
  };

  return (
    <View style={[styles.stepRow, { borderBottomColor: colors.border }]}>
      <Text style={[styles.stepLabel, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{field.label}</Text>
      <View style={styles.stepper}>
        <Pressable onPress={() => step(-1)} style={({ pressed }) => [styles.stepBtn, { backgroundColor: colors.secondary, opacity: pressed ? 0.6 : 1 }]}>
          <Feather name="minus" size={14} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.stepVal, { color: "#00FFB2", fontFamily: "Inter_700Bold", minWidth: 70, textAlign: "center" }]}>
          {formatted}{field.unit}
        </Text>
        <Pressable onPress={() => step(1)} style={({ pressed }) => [styles.stepBtn, { backgroundColor: colors.secondary, opacity: pressed ? 0.6 : 1 }]}>
          <Feather name="plus" size={14} color={colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;
  const [local, setLocal] = useState<Partial<RiskProfile>>({});
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const { data: riskStatus } = useQuery<RiskStatus>({
    queryKey: ["risk-status"],
    queryFn: () => apiGet<RiskStatus>("/risk/status"),
    refetchInterval: 15000,
  });

  const profile = riskStatus?.profile;

  useEffect(() => {
    if (profile && Object.keys(local).length === 0) {
      setLocal({});
    }
  }, [profile]);

  const merged: Partial<RiskProfile> = { ...profile, ...local };

  const saveMutation = useMutation({
    mutationFn: (updates: Partial<RiskProfile>) => apiPost<RiskProfile>("/risk/profile", updates),
    onSuccess: () => {
      setSavedAt(Date.now());
      setLocal({});
      qc.invalidateQueries({ queryKey: ["risk-status"] });
    },
  });

  const isDirty = Object.keys(local).length > 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: topPad + 12, paddingBottom: bottomPad + 180 }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>Settings</Text>

      <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
          <Feather name="shield" size={14} color="#00FFB2" />
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>Risk Limitleri</Text>
          {savedAt && !isDirty && (
            <Text style={[styles.savedText, { color: "#00FFB2", fontFamily: "Inter_500Medium" }]}>✓ kaydedildi</Text>
          )}
        </View>
        <Text style={[styles.desc, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          Bu limitler sunucu tarafında zorunlu kılınır. AI ajan bu sınırları aşamaz.
        </Text>

        {FIELDS.map((f) => (
          <StepRow
            key={String(f.key)}
            field={f}
            value={Number(merged[f.key] ?? f.min)}
            onChange={(v) => setLocal((l) => ({ ...l, [f.key]: v }))}
          />
        ))}

        {isDirty && (
          <Pressable
            style={({ pressed }) => [styles.saveBtn, { backgroundColor: "#00FFB2", opacity: pressed || saveMutation.isPending ? 0.7 : 1 }]}
            onPress={() => saveMutation.mutate({ ...merged })}
            disabled={saveMutation.isPending}
          >
            <Text style={[styles.saveBtnText, { color: "#0b1326", fontFamily: "Inter_700Bold" }]}>
              {saveMutation.isPending ? "Kaydediliyor…" : "Sunucuya Kaydet"}
            </Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
          <Feather name="key" size={14} color="#00FFB2" />
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>Exchange Vault</Text>
        </View>
        {[
          ["Binance", "BINANCE_API_KEY"],
          ["Bybit", "BYBIT_API_KEY"],
          ["OKX", "OKX_API_KEY"],
          ["KuCoin", "KUCOIN_API_KEY"],
          ["Kraken", "KRAKEN_API_KEY"],
        ].map(([name]) => (
          <View key={name} style={[styles.exchangeRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.exName, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>{name}</Text>
            <View style={[styles.lockBadge, { borderColor: colors.border }]}>
              <Feather name="lock" size={11} color={colors.mutedForeground} />
              <Text style={[styles.lockText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>Replit Secrets</Text>
            </View>
          </View>
        ))}
        <Text style={[styles.vaultNote, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          Replit → Secrets bölümüne {"{EXCHANGE}_API_KEY"} formatında ekle. KuCoin / OKX için ayrıca passphrase gereklidir.
        </Text>
      </View>

      <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
          <Feather name="info" size={14} color={colors.mutedForeground} />
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>Sistem Bilgisi</Text>
        </View>
        {[
          ["Versiyon", "v5.0.0"],
          ["Backend", "Express 5 + CCXT 4.5"],
          ["AI Modeli", "claude-sonnet-4-6"],
          ["Veri Kaynağı", "KuCoin (genel)"],
          ["PolicyGuard", "11 kontrol aktif"],
          ["Ledger", "JSONL kalıcı append-only"],
        ].map(([label, val]) => (
          <View key={label} style={[styles.infoRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.infoLabel, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{label}</Text>
            <Text style={[styles.infoVal, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>{val}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
    <AgentChatSheet
      pageId="settings"
      pageContext="Settings sayfası — risk limitleri, exchange vault, sistem bilgisi"
    />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 16 },
  title: { fontSize: 22 },
  section: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  sectionTitle: { fontSize: 14, flex: 1 },
  savedText: { fontSize: 12 },
  desc: { fontSize: 12, lineHeight: 18, paddingHorizontal: 14, paddingVertical: 10 },
  stepRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  stepLabel: { fontSize: 13, flex: 1 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  stepVal: { fontSize: 14 },
  saveBtn: { margin: 14, borderRadius: 10, paddingVertical: 14, alignItems: "center" },
  saveBtnText: { fontSize: 14 },
  exchangeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  exName: { fontSize: 14 },
  lockBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  lockText: { fontSize: 11 },
  vaultNote: { fontSize: 11, lineHeight: 16, padding: 14 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  infoLabel: { fontSize: 13 },
  infoVal: { fontSize: 13 },
});
