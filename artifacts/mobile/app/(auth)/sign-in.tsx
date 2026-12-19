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

export default function SignInScreen() {
  useWarmUpBrowser();

  const { isLoaded } = useAuth();
  const clerk = useClerk();
  const router = useRouter();
  const { startSSOFlow } = useSSO();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [pendingSecondFactor, setPendingSecondFactor] = useState(false);
  // true = email_code is the first factor (no password on account), false = it's 2FA
  const [otpIsFirstFactor, setOtpIsFirstFactor] = useState(false);
  // Восстановление пароля (аудит 19.12): «Забыли пароль?»
  const [resetFlow, setResetFlow] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  // ── Google OAuth ─────────────────────────────────────────────────────────────
  const handleGoogleSignIn = useCallback(async () => {
    setError(null);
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
        setError("Вход через Google не завершён. Если вы закрыли браузер, попробуйте снова.");
      }
    } catch (err: unknown) {
      reportStartup("oauth-error");
      console.log("[Google SignIn] error:", JSON.stringify(err, null, 2));
      const clerkErr = err as { errors?: { message?: string }[] };
      setError(clerkErr.errors?.[0]?.message ?? "Не удалось войти через Google.");
    } finally {
      setGoogleLoading(false);
    }
  }, [startSSOFlow]);

  // ── Email + password sign-in ─────────────────────────────────────────────────
  const handleSignIn = async () => {
    const signIn = clerk.client?.signIn;
    console.log("[SignIn] start, isLoaded:", isLoaded, "signIn:", !!signIn);
    if (!isLoaded || !signIn) return;
    setError(null);
    setLoading(true);
    try {
      const result = await signIn.create({ identifier: email, password });
      console.log("[SignIn] status:", result.status, "sessionId:", result.createdSessionId);
      if (result.status === "complete") {
        try { await clerk.setActive({ session: result.createdSessionId }); } catch (_) {}
        router.replace("/");
      } else if (result.status === "needs_second_factor") {
        await signIn.prepareSecondFactor({ strategy: "email_code" });
        setPendingSecondFactor(true);
      } else {
        setError(`Не удалось войти (статус: ${result.status}). Попробуйте ещё раз.`);
      }
    } catch (err: unknown) {
      console.log("[SignIn] error:", JSON.stringify(err, null, 2));
      const clerkErr = err as { errors?: { code?: string; message?: string }[] };
      const code = clerkErr.errors?.[0]?.code;
      if (code === "session_exists") { router.replace("/"); return; }
      if (code === "strategy_for_user_invalid") {
        // Account has no password (e.g. created via Google OAuth).
        // Fall back to email OTP sign-in.
        try {
          const signIn2 = clerk.client?.signIn;
          if (!signIn2) throw new Error("no signIn");
          await signIn2.create({ identifier: email, strategy: "email_code" });
          setOtpIsFirstFactor(true);
          setPendingSecondFactor(true);
          return;
        } catch (fallbackErr: unknown) {
          console.log("[SignIn] email_code fallback error:", JSON.stringify(fallbackErr, null, 2));
          setError("Этот аккаунт создан через Google. Нажмите «Войти через Google» выше.");
          return;
        }
      }
      setError(clerkErr.errors?.[0]?.message ?? "Ошибка входа. Проверьте email и пароль.");
    } finally {
      setLoading(false);
    }
  };

  // ── OTP verification (2FA or email-only account) ─────────────────────────────
  const handleVerifySecondFactor = async () => {
    const signIn = clerk.client?.signIn;
    if (!signIn) return;
    setError(null);
    setLoading(true);
    try {
      // If email_code is the first factor (account has no password), use attemptFirstFactor.
      // Otherwise it's a true 2FA step — use attemptSecondFactor.
      const result = otpIsFirstFactor
        ? await signIn.attemptFirstFactor({ strategy: "email_code", code })
        : await signIn.attemptSecondFactor({ strategy: "email_code", code });
      console.log("[SignIn] OTP status:", result.status, "sessionId:", result.createdSessionId);
      if (result.status === "complete") {
        try { await clerk.setActive({ session: result.createdSessionId }); } catch (_) {}
        router.replace("/");
      } else {
        setError(`Не удалось подтвердить (статус: ${result.status}).`);
      }
    } catch (err: unknown) {
      console.log("[SignIn] OTP error:", JSON.stringify(err, null, 2));
      const clerkErr = err as { errors?: { message?: string }[] };
      setError(clerkErr.errors?.[0]?.message ?? "Неверный код. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  };

  // ── Восстановление пароля ────────────────────────────────────────────────────
  const handleForgotPassword = async () => {
    const signIn = clerk.client?.signIn;
    if (!isLoaded || !signIn) return;
    if (!email.trim()) {
      setError("Введите email, чтобы восстановить пароль.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signIn.create({ identifier: email.trim(), strategy: "reset_password_email_code" });
      setResetFlow(true);
    } catch (err: unknown) {
      const clerkErr = err as { errors?: { message?: string }[] };
      setError(clerkErr.errors?.[0]?.message ?? "Не удалось отправить код.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    const signIn = clerk.client?.signIn;
    if (!signIn) return;
    setError(null);
    setLoading(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: "reset_password_email_code",
        code,
        password: newPassword,
      });
      if (result.status === "complete") {
        try { await clerk.setActive({ session: result.createdSessionId }); } catch (_) {}
        router.replace("/");
      } else {
        setError(`Не удалось изменить пароль (статус: ${result.status}).`);
      }
    } catch (err: unknown) {
      const clerkErr = err as { errors?: { message?: string }[] };
      setError(clerkErr.errors?.[0]?.message ?? "Неверный код или слабый пароль.");
    } finally {
      setLoading(false);
    }
  };

  // ── Восстановление пароля: код + новый пароль ────────────────────────────────
  if (resetFlow) {
    return (
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={styles.logoBox}>
                <Text style={styles.logoText}>✉️</Text>
              </View>
              <Text style={styles.title}>Новый пароль</Text>
              <Text style={styles.subtitle}>Код отправлен на {email.trim()}</Text>
            </View>
            <View style={styles.form}>
              {error ? <View style={styles.errorBox}><Text style={styles.errorBoxText}>{error}</Text></View> : null}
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
              <View style={styles.field}>
                <Text style={styles.label}>Новый пароль</Text>
                <TextInput
                  style={styles.input}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Минимум 8 символов"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry
                />
              </View>
              <TouchableOpacity
                style={[styles.button, (!code || !newPassword || loading) ? styles.buttonDisabled : null]}
                onPress={handleResetPassword}
                disabled={!code || !newPassword || loading}
                activeOpacity={0.85}
              >
                {loading ? <ActivityIndicator color="#0f1419" size="small" /> : <Text style={styles.buttonText}>Сменить пароль</Text>
                }
              </TouchableOpacity>
              <TouchableOpacity onPress={handleForgotPassword} style={styles.resendBtn}>
                <Text style={styles.link}>Отправить код повторно</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setResetFlow(false); setError(null); }}
                style={styles.resendBtn}
              >
                <Text style={styles.link}>Назад ко входу</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ── OTP screen ───────────────────────────────────────────────────────────────
  if (pendingSecondFactor) {
    return (
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={styles.logoBox}>
                <Text style={styles.logoText}>✉️</Text>
              </View>
              <Text style={styles.title}>Подтвердите вход</Text>
              <Text style={styles.subtitle}>Код отправлен на {email}</Text>
            </View>
            <View style={styles.form}>
              {error ? <View style={styles.errorBox}><Text style={styles.errorBoxText}>{error}</Text></View> : null}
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
                onPress={handleVerifySecondFactor}
                disabled={!code || loading}
                activeOpacity={0.85}
              >
                {loading ? <ActivityIndicator color="#0f1419" size="small" /> : <Text style={styles.buttonText}>Подтвердить</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => { await clerk.client?.signIn?.prepareSecondFactor({ strategy: "email_code" }); }}
                style={styles.resendBtn}
              >
                <Text style={styles.link}>Отправить код повторно</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ── Main sign-in screen ───────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={styles.logoBox}>
              <Text style={styles.logoText}>📚</Text>
            </View>
            <Text style={styles.title}>С возвращением</Text>
            <Text style={styles.subtitle}>Войдите в свой аккаунт</Text>
          </View>

          <View style={styles.form}>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorBoxText}>{error}</Text>
              </View>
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
                  <Text style={styles.googleBtnText}>Войти через Google</Text>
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
                placeholder="Введите пароль"
                placeholderTextColor="#94a3b8"
                secureTextEntry
              />
            </View>

            <TouchableOpacity
              onPress={handleForgotPassword}
              disabled={!isLoaded || loading}
              style={styles.forgotBtn}
              hitSlop={6}
            >
              <Text style={styles.link}>Забыли пароль?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, (!isLoaded || !email || !password || loading) ? styles.buttonDisabled : null]}
              onPress={handleSignIn}
              disabled={!isLoaded || !email || !password || loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#0f1419" size="small" />
              ) : (
                <Text style={styles.buttonText}>Войти</Text>
              )}
            </TouchableOpacity>

            <View style={styles.footer}>
              <Text style={styles.footerText}>Нет аккаунта? </Text>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              <Link href={"/(auth)/sign-up" as any}>
                <Text style={styles.link}>Зарегистрироваться</Text>
              </Link>
            </View>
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
  forgotBtn: { alignItems: "flex-end" },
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
