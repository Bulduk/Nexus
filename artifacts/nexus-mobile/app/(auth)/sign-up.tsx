import { useSignUp } from "@clerk/expo";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Link, useRouter } from "expo-router";
import React, { useState } from "react";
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

export default function SignUpScreen() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  const loading = fetchStatus === "fetching";
  const needsVerification =
    signUp.status === "missing_requirements" &&
    signUp.unverifiedFields.includes("email_address") &&
    signUp.missingFields.length === 0;

  const submit = async () => {
    setSubmitErr(null);
    void Haptics.selectionAsync();
    try {
      const { error } = await signUp.password({ emailAddress: email, password });
      if (error) {
        setSubmitErr(error.message ?? "Kayıt başarısız");
        return;
      }
      await signUp.verifications.sendEmailCode();
    } catch (e: any) {
      setSubmitErr(e?.message ?? "Beklenmeyen hata");
    }
  };

  const verify = async () => {
    setSubmitErr(null);
    try {
      await signUp.verifications.verifyEmailCode({ code });
      if (signUp.status === "complete") {
        await signUp.finalize({
          navigate: () => router.replace("/(tabs)"),
        });
      } else {
        setSubmitErr(`Doğrulama tamamlanamadı: ${signUp.status}`);
      }
    } catch (e: any) {
      setSubmitErr(e?.message ?? "Kod doğrulanamadı");
    }
  };

  const fieldErr =
    errors.fields.emailAddress?.message ??
    errors.fields.password?.message ??
    errors.fields.code?.message ??
    submitErr;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <View style={styles.logoBadge}>
            <Feather name="zap" size={28} color="#0b1326" />
          </View>
          <Text style={styles.title}>Nexus'a katıl</Text>
          <Text style={styles.subtitle}>7 gün ücretsiz deneme</Text>
        </View>

        <View style={styles.card}>
          {needsVerification ? (
            <>
              <Text style={styles.cardTitle}>E-postanı doğrula</Text>
              <Text style={styles.helper}>
                {email} adresine 6 haneli bir kod gönderdik.
              </Text>
              <Text style={styles.label}>Doğrulama kodu</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                placeholder="123456"
                placeholderTextColor="#5b6376"
                maxLength={6}
              />
              {fieldErr ? <Text style={styles.error}>{fieldErr}</Text> : null}
              <Pressable
                onPress={verify}
                disabled={code.length < 6 || loading}
                style={({ pressed }) => [
                  styles.cta,
                  (code.length < 6 || loading) && styles.ctaDisabled,
                  pressed && { opacity: 0.85 },
                ]}
              >
                {loading ? (
                  <ActivityIndicator color="#0b1326" />
                ) : (
                  <Text style={styles.ctaText}>Doğrula ve devam et</Text>
                )}
              </Pressable>
              <Pressable
                onPress={() => signUp.verifications.sendEmailCode()}
                style={styles.resend}
              >
                <Text style={styles.resendText}>Kodu yeniden gönder</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.cardTitle}>Hesap oluştur</Text>

              <Text style={styles.label}>E-posta</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                placeholder="ornek@mail.com"
                placeholderTextColor="#5b6376"
              />

              <Text style={styles.label}>Şifre</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="new-password"
                placeholder="En az 8 karakter"
                placeholderTextColor="#5b6376"
              />

              {fieldErr ? <Text style={styles.error}>{fieldErr}</Text> : null}

              <Pressable
                onPress={submit}
                disabled={!email || !password || loading}
                style={({ pressed }) => [
                  styles.cta,
                  (!email || !password || loading) && styles.ctaDisabled,
                  pressed && { opacity: 0.85 },
                ]}
              >
                {loading ? (
                  <ActivityIndicator color="#0b1326" />
                ) : (
                  <Text style={styles.ctaText}>Kayıt ol</Text>
                )}
              </Pressable>

              <View nativeID="clerk-captcha" />

              <View style={styles.footer}>
                <Text style={styles.footerText}>Zaten hesabın var mı? </Text>
                <Link href="/(auth)/sign-in" asChild>
                  <Pressable>
                    <Text style={styles.link}>Giriş yap</Text>
                  </Pressable>
                </Link>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: "#0b1326" },
  scroll: { padding: 24, paddingBottom: 48 },
  brand: { alignItems: "center", marginBottom: 32 },
  logoBadge: {
    width: 56, height: 56, borderRadius: 16, backgroundColor: "#00C9A7",
    alignItems: "center", justifyContent: "center", marginBottom: 12,
  },
  title: { color: "#fff", fontSize: 28, fontFamily: "Inter_700Bold" },
  subtitle: { color: "#00C9A7", fontSize: 13, fontFamily: "Inter_500Medium", marginTop: 4 },
  card: {
    backgroundColor: "rgba(255,255,255,0.04)", borderRadius: 20, padding: 24,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.08)",
  },
  cardTitle: { color: "#fff", fontSize: 18, fontFamily: "Inter_600SemiBold", marginBottom: 16 },
  helper: { color: "#9aa3b2", fontSize: 13, fontFamily: "Inter_400Regular", marginBottom: 16, lineHeight: 19 },
  label: {
    color: "#9aa3b2", fontSize: 12, fontFamily: "Inter_500Medium",
    marginBottom: 6, marginTop: 8, letterSpacing: 0.3, textTransform: "uppercase",
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 12, color: "#fff",
    fontSize: 15, fontFamily: "Inter_400Regular",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.08)",
  },
  error: { color: "#ff6b6b", fontSize: 13, fontFamily: "Inter_500Medium", marginTop: 12 },
  cta: {
    backgroundColor: "#00C9A7", borderRadius: 12, paddingVertical: 14,
    alignItems: "center", marginTop: 20,
  },
  ctaDisabled: { opacity: 0.4 },
  ctaText: { color: "#0b1326", fontSize: 15, fontFamily: "Inter_700Bold", letterSpacing: 0.3 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 20 },
  footerText: { color: "#8e9192", fontFamily: "Inter_400Regular", fontSize: 13 },
  link: { color: "#00C9A7", fontFamily: "Inter_600SemiBold", fontSize: 13 },
  resend: { alignItems: "center", marginTop: 12 },
  resendText: { color: "#00C9A7", fontFamily: "Inter_500Medium", fontSize: 13 },
});
