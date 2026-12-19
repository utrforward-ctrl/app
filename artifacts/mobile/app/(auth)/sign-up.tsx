import { useAuth, useClerk, useSSO } from "@clerk/expo";
import { makeOAuthRedirectUri } from "@/utils/oauthRedirect";
import { reportStartup } from "@/utils/startup";
import { Link, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Required for Android: completes any pending OAuth session on mount
WebBrowser.maybeCompleteAuthSession();

// Warm up the browser on Android so OAuth opens faster
function useWarmUpBrowser() {
  useEffect(() => {
    if (Platform.OS !== "android") return;
    void WebBrowser.warmUpAsync();
    return () => { void WebBrowser.coolDownAsync(); };
  }, []);
}

export default function SignUpScreen() {
  useWarmUpBrowser();

  const { isLoaded } = useAuth();
  const clerk = useClerk();
  const router = useRouter();
  const { startSSOFlow } = useSSO();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);

  // ── Google OAuth (handles both sign-up and sign-in) ──────────────────────────
  const handleGoogleSignIn = useCallback(async () => {
    setSubmitError(null);
    setGoogleLoading(true);
    try {
      reportStartup("oauth-start");
      const { createdSessionId, setActive } = await startSSOFlow({
        strategy: "oauth_google",
        redirectUrl: makeOAuthRedirectUri(),
      });
      reportStartup("oauth-callback");
      if (createdSessionId && setActive) {
        // Pass a no-op navigate to prevent location.href error in React Native.
        // AuthNavigationGuard handles the actual redirect when isSignedIn changes.
        await setActive({ session: createdSessionId, navigate: async () => {} });
        reportStartup("oauth-session-ready");
        router.replace("/");
      } else {
        reportStartup("oauth-incomplete");
        setSubmitError("Вход через Google не завершён. Если вы закрыли браузер, попробуйте снова.");
      }
    } catch (err: unknown) {
      reportStartup("oauth-error");
      console.log("[Google SignUp] error:", JSON.stringify(err, null, 2));
      const clerkErr = err as { errors?: { message?: string }[] };
      setSubmitError(clerkErr.errors?.[0]?.message ?? "Не удалось войти через Google.");
    } finally {
      setGoogleLoading(false);
    }
  }, [startSSOFlow]);

  // ── Email + password sign-up ─────────────────────────────────────────────────
  const handleSignUp = async () => {
    if (!isLoaded) return;
    setSubmitError(null);
    setLoading(true);
    try {
      // Clear any stale session before starting a new sign-up
      if (clerk.session) {
        await clerk.signOut(async () => {});
      }
      const signUp = clerk.client?.signUp;
      if (!signUp) {
        setSubmitError("Клиент не готов, попробуйте ещё раз.");
        return;
      }
      const created = await signUp.create({ emailAddress: email, password });
      console.log("[SignUp] create status:", created.status);
      if (created.status === "complete") {
        await clerk.setActive({ session: created.createdSessionId });
        router.replace("/");
        return;
      }
      await signUp.prepareVerification({ strategy: "email_code" });
      setPendingVerification(true);
    } catch (err: unknown) {
      console.log("[SignUp] error:", JSON.stringify(err, null, 2));
      const clerkErr = err as { errors?: { message?: string; longMessage?: string }[]; message?: string };
      const msg =
        clerkErr.errors?.[0]?.longMessage ??
        clerkErr.errors?.[0]?.message ??
        clerkErr.message ??
        "Ошибка регистрации. Попробуйте другой email.";
      setSubmitError(msg);
    } finally {
      setLoading(false);
    }
  };

  // ── Email OTP verification ────────────────────────────────────────────────────
  const handleVerify = async () => {
    const signUp = clerk.client?.signUp;
    if (!signUp) return;
    setSubmitError(null);
    setLoading(true);
    try {
      const result = await signUp.attemptVerification({ strategy: "email_code", code });
      if (result.status === "complete") {
        await clerk.setActive({ session: result.createdSessionId });
        router.replace("/");
      }
    } catch (err: unknown) {
      console.log("[Verify] error:", JSON.stringify(err, null, 2));
      const clerkErr = err as { errors?: { code?: string; message?: string }[] };
      const errorCode = clerkErr.errors?.[0]?.code;
      if (errorCode === "session_exists") {
        router.replace("/");
        return;
      }
      setSubmitError(clerkErr.errors?.[0]?.message ?? "Неверный код подтверждения.");
    } finally {
      setLoading(false);
    }
  };

  // ── OTP screen ───────────────────────────────────────────────────────────────
  if (pendingVerification) {
    return (
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={styles.logoBox}>
                <Text style={styles.logoText}>✉️</Text>
              </View>
              <Text style={styles.title}>Подтвердите email</Text>
              <Text style={styles.subtitle}>Код отправлен на {email}</Text>
            </View>

            <View style={styles.form}>
              {submitError ? (
                <View style={styles.errorBox}><Text style={styles.errorBoxText}>{submitError}</Text></View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.label}>Код подтверждения</Text>
                <TextInput
                  style={styles.input}
                  value={code}
                  onChangeText={setCode}
                  placeholder="Введите 6-значный код"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  autoFocus
                />
              </View>

              <TouchableOpacity
                style={[styles.button, (!code || loading) ? styles.buttonDisabled : null]}
                onPress={handleVerify}
                disabled={!code || loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator color="#0f1419" size="small" />
                ) : (
                  <Text style={styles.buttonText}>Подтвердить</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => clerk.client?.signUp?.prepareVerification({ strategy: "email_code" })}
                style={styles.resendBtn}
              >
                <Text style={styles.link}>Отправить код повторно</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setPendingVerification(false); setCode(""); setSubmitError(null); }}
                style={styles.resendBtn}
              >
                <Text style={styles.link}>Изменить email</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ── Main sign-up screen ───────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={styles.logoBox}>
              <Text style={styles.logoText}>📚</Text>
            </View>
            <Text style={styles.title}>Создать аккаунт</Text>
            <Text style={styles.subtitle}>Начните учиться прямо сейчас</Text>
          </View>

          <View style={styles.form}>
            {submitError ? (
              <View style={styles.errorBox}><Text style={styles.errorBoxText}>{submitError}</Text></View>
            ) : null}

            {/* Google OAuth button */}
            <TouchableOpacity
              style={[styles.googleBtn, googleLoading && styles.buttonDisabled]}
              onPress={handleGoogleSignIn}
              disabled={googleLoading}
              activeOpacity={0.8}
            >
              {googleLoading ? (
                <ActivityIndicator color="#f4ede0" size="small" />
              ) : (
                <>
                  <Text style={styles.googleG}>G</Text>
                  <Text style={styles.googleBtnText}>Зарегистрироваться через Google</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>или</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="Введите email"
                placeholderTextColor="#94a3b8"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Пароль</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Минимум 8 символов"
                placeholderTextColor="#94a3b8"
                secureTextEntry
              />
            </View>

            <TouchableOpacity
              style={[styles.button, (!isLoaded || !email || !password || loading) ? styles.buttonDisabled : null]}
              onPress={handleSignUp}
              disabled={!isLoaded || !email || !password || loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#0f1419" size="small" />
              ) : (
                <Text style={styles.buttonText}>Зарегистрироваться</Text>
              )}
            </TouchableOpacity>

            <View style={styles.footer}>
              <Text style={styles.footerText}>Уже есть аккаунт? </Text>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              <Link href={"/(auth)/sign-in" as any}>
                <Text style={styles.link}>Войти</Text>
              </Link>
            </View>

            <View nativeID="clerk-captcha" />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0f1419" },
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 40 },
  header: { alignItems: "center", marginBottom: 40 },
  logoBox: {
    width: 64, height: 64, borderRadius: 20,
    backgroundColor: "#1a2028", borderWidth: 1, borderColor: "#2a3441",
    alignItems: "center", justifyContent: "center", marginBottom: 20,
  },
  logoText: { fontSize: 28 },
  title: { fontSize: 26, fontWeight: "700", color: "#f4ede0", letterSpacing: -0.5, marginBottom: 6 },
  subtitle: { fontSize: 15, color: "#94a3b8" },
  form: { gap: 16 },
  errorBox: {
    backgroundColor: "rgba(239,68,68,0.12)", borderRadius: 12,
    borderWidth: 1, borderColor: "rgba(239,68,68,0.3)", padding: 14,
  },
  errorBoxText: { color: "#ef4444", fontSize: 13, textAlign: "center" },
  googleBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    backgroundColor: "#1a2028", borderRadius: 14,
    borderWidth: 1, borderColor: "#2a3441",
    paddingVertical: 15,
  },
  googleG: { fontSize: 17, fontWeight: "700", color: "#4285F4" },
  googleBtnText: { color: "#f4ede0", fontSize: 15, fontWeight: "600" },
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: "#2a3441" },
  dividerText: { color: "#94a3b8", fontSize: 13 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: "600", color: "#f4ede0" },
  input: {
    backgroundColor: "#1a2028", borderRadius: 12,
    borderWidth: 1, borderColor: "#2a3441",
    paddingHorizontal: 16, paddingVertical: 14,
    color: "#f4ede0", fontSize: 15,
  },
  button: {
    backgroundColor: "#5eead4", borderRadius: 14,
    paddingVertical: 15, alignItems: "center", marginTop: 8,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: "#0f1419", fontSize: 15, fontWeight: "700" },
  footer: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", marginTop: 8 },
  footerText: { color: "#94a3b8", fontSize: 14 },
  link: { color: "#5eead4", fontSize: 14, fontWeight: "600" },
  resendBtn: { alignItems: "center", paddingVertical: 8 },
});
