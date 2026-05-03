import { Feather } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { useColors } from "@/hooks/useColors";
import { apiGet, apiPost, type RiskStatus } from "@/lib/api";

interface Msg {
  role: "user" | "assistant";
  ts: number;
  content: string;
}

const BOOT_MSG =
  `NEXUS.PRIME > Sistem online.\n\nModeller: OpenClaw · Mirofish · Betafish · Onyx\nVeri: KuCoin (genel) + Binance (private)\nCouncil: 4-ajan oy sistemi aktif\n\nKomutlar: [SCAN] [ROUTE] [REPORT] [COUNCIL] [RISK]\nTürkçe veya İngilizce konuşabilirsin.`;

export default function NexusScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: "assistant", ts: Date.now(), content: BOOT_MSG },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const { data: riskStatus } = useQuery<RiskStatus>({
    queryKey: ["risk-status"],
    queryFn: () => apiGet<RiskStatus>("/risk/status"),
    refetchInterval: 8000,
  });

  const profile = riskStatus?.profile;
  const isKilled = profile?.killSwitchEngaged ?? false;
  const isArmed = profile?.liveTradingArmed ?? false;

  const scrollToEnd = useCallback(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }, []);

  useEffect(() => {
    scrollToEnd();
  }, [msgs]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;

    const userMsg: Msg = { role: "user", ts: Date.now(), content: text };
    const newMsgs = [...msgs, userMsg];
    setMsgs(newMsgs);
    setInput("");
    setSending(true);
    Haptics.selectionAsync();

    try {
      const apiMsgs = newMsgs
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await apiPost<{ content: [{ text: string }] }>("/chat", {
        messages: apiMsgs,
        agent_id: "nexus_prime",
      });

      const reply = res.content?.[0]?.text ?? "—";
      setMsgs((prev) => [...prev, { role: "assistant", ts: Date.now(), content: reply }]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setMsgs((prev) => [
        ...prev,
        {
          role: "assistant",
          ts: Date.now(),
          content: `⚠️ Hata: ${err instanceof Error ? err.message : String(err)}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  }, [input, msgs, sending]);

  const modeColor = isKilled ? "#FF4D6D" : isArmed ? "#00FFB2" : "#F59E0B";
  const modeLabel = isKilled ? "KILLED" : isArmed ? "LIVE" : "PAPER";

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { paddingTop: topPad + 8, borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.brand, { color: "#00C9A7" }]}>NEXUS PRIME</Text>
          <Text style={[styles.brandSub, { color: colors.mutedForeground }]}>Supervisor AI · v5</Text>
        </View>
        <View style={styles.topBarRight}>
          <View style={[styles.modePill, { borderColor: `${modeColor}55`, backgroundColor: `${modeColor}18` }]}>
            <View style={[styles.modeDot, { backgroundColor: modeColor }]} />
            <Text style={[styles.modeTxt, { color: modeColor }]}>{modeLabel}</Text>
          </View>
          <Pressable
            style={[styles.iconBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
            onPress={() => {
              setMsgs([{ role: "assistant", ts: Date.now(), content: BOOT_MSG }]);
              Haptics.selectionAsync();
            }}
          >
            <Feather name="refresh-cw" size={14} color={colors.mutedForeground} />
          </Pressable>
        </View>
      </View>

      <View style={[styles.agentsRow, { borderBottomColor: colors.border }]}>
        {[
          { id: "openclaw", label: "OpenClaw", role: "executor", color: "#00FFB2" },
          { id: "mirofish", label: "Mirofish", role: "signals", color: "#60A5FA" },
          { id: "betafish", label: "Betafish", role: "arbitrage", color: "#A78BFA" },
          { id: "onyx", label: "Onyx", role: "research", color: "#F59E0B" },
        ].map((a) => (
          <View key={a.id} style={[styles.agentChip, { backgroundColor: `${a.color}14`, borderColor: `${a.color}33` }]}>
            <View style={[styles.agentDot, { backgroundColor: a.color }]} />
            <Text style={[styles.agentLabel, { color: a.color }]}>{a.label}</Text>
          </View>
        ))}
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.chatArea}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.msgList}
          contentContainerStyle={[styles.msgContent, { paddingBottom: insets.bottom + 16 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {msgs.map((m, i) => (
            <View
              key={i}
              style={[
                styles.bubble,
                m.role === "user" ? styles.bubbleUser : styles.bubbleAI,
              ]}
            >
              {m.role === "assistant" && (
                <Text style={styles.bubbleFrom}>NEXUS.PRIME</Text>
              )}
              <Text
                style={[
                  styles.bubbleTxt,
                  { color: m.role === "user" ? "#00C9A7" : "#CBD5E1" },
                ]}
              >
                {m.content}
              </Text>
              <Text style={styles.bubbleTs}>
                {new Date(m.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
              </Text>
            </View>
          ))}
          {sending && (
            <View style={[styles.bubble, styles.bubbleAI]}>
              <Text style={styles.bubbleFrom}>NEXUS.PRIME</Text>
              <View style={styles.typingRow}>
                <ActivityIndicator size="small" color="#00C9A7" />
                <Text style={styles.typingTxt}>işleniyor…</Text>
              </View>
            </View>
          )}
        </ScrollView>

        <View style={[styles.inputArea, { borderTopColor: colors.border, paddingBottom: insets.bottom + 4 }]}>
          <View style={styles.quickBtns}>
            {["[SCAN] BTC", "[REPORT]", "[COUNCIL]", "[RISK]"].map((cmd) => (
              <Pressable
                key={cmd}
                style={[styles.quickBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
                onPress={() => {
                  setInput(cmd + " ");
                  inputRef.current?.focus();
                  Haptics.selectionAsync();
                }}
              >
                <Text style={[styles.quickBtnTxt, { color: colors.mutedForeground }]}>{cmd}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.inputRow}>
            <TextInput
              ref={inputRef}
              value={input}
              onChangeText={setInput}
              placeholder="NEXUS PRIME'a komut ver…"
              placeholderTextColor={colors.mutedForeground}
              onSubmitEditing={send}
              returnKeyType="send"
              blurOnSubmit={false}
              style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
              multiline
            />
            <Pressable
              style={[styles.sendBtn, { opacity: !input.trim() || sending ? 0.4 : 1 }]}
              onPress={send}
              disabled={!input.trim() || sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <Feather name="send" size={16} color="#000" />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brand: { fontSize: 17, fontFamily: "Inter_700Bold", letterSpacing: 1 },
  brandSub: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 2, letterSpacing: 0.3 },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  modePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  modeDot: { width: 6, height: 6, borderRadius: 3 },
  modeTxt: { fontSize: 10, fontFamily: "Inter_700Bold", letterSpacing: 0.8 },
  iconBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  agentsRow: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  agentChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  agentDot: { width: 5, height: 5, borderRadius: 3 },
  agentLabel: { fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 0.3 },
  chatArea: { flex: 1 },
  msgList: { flex: 1 },
  msgContent: { padding: 14, gap: 12 },
  bubble: {
    maxWidth: "88%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  bubbleAI: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.04)",
    borderColor: "rgba(255,255,255,0.08)",
  },
  bubbleUser: {
    alignSelf: "flex-end",
    backgroundColor: "rgba(0,201,167,0.1)",
    borderColor: "rgba(0,201,167,0.2)",
  },
  bubbleFrom: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    color: "#00C9A7",
    letterSpacing: 1,
    marginBottom: 2,
  },
  bubbleTxt: { fontSize: 13, lineHeight: 20, fontFamily: "Inter_400Regular" },
  bubbleTs: { fontSize: 9, color: "#374151", fontFamily: "Inter_400Regular", marginTop: 2 },
  typingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  typingTxt: { fontSize: 12, color: "#6B7280", fontFamily: "Inter_400Regular" },
  inputArea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingHorizontal: 12,
    gap: 8,
  },
  quickBtns: {
    flexDirection: "row",
    gap: 6,
  },
  quickBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  quickBtnTxt: { fontSize: 10, fontFamily: "Inter_500Medium" },
  inputRow: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  input: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    maxHeight: 100,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#00C9A7",
    alignItems: "center",
    justifyContent: "center",
  },
});
