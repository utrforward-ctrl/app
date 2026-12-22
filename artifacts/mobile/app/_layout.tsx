// Browser API polyfills for @clerk/clerk-js/headless — must be first import
import "@/polyfills/clerk";

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { ClerkProvider, useAuth, useUser } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as SecureStore from "expo-secure-store";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Text, TouchableOpacity, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

// Module-level sign-out trigger — avoids calling clerk.signOut() which hangs in Hermes.
// Clears the SecureStore JWT and remounts ClerkProvider (fresh init, no token → sign-in).
const CLERK_JWT_KEY = "__clerk_client_jwt";
let _triggerSignOut: (() => void) | null = null;
export async function manualSignOut() {
  try {
    await SecureStore.deleteItemAsync(CLERK_JWT_KEY);
  } catch (_) { /* ignore */ }
  _triggerSignOut?.();
}

// Аудит 19.12: кнопка «Повторить» на офлайн-экране перезапускает ClerkProvider
// (remount), не трогая сохранённый токен.
let _triggerClerkRetry: (() => void) | null = null;

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { CardsProvider, setAuthTokenGetter, useCards } from "@/contexts/CardsContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { useTranslations } from "@/hooks/useTranslations";
import { reportStartup } from "@/utils/startup";
import { useOverdueDemotion } from "@/hooks/useOverdueDemotion";

if (Platform.OS === "web" && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then(regs => {
    regs.forEach(r => r.unregister());
  });
}

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
const proxyUrl = process.env.EXPO_PUBLIC_CLERK_PROXY_URL || undefined;

function AuthNavigationGuard() {
  const { isSignedIn, isLoaded } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isLoaded) return;
    const inAuthGroup = (segments[0] as string) === "(auth)";
    if (!isSignedIn && !inAuthGroup) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      router.replace("/(auth)/sign-in" as any);
    } else if (isSignedIn && inAuthGroup) {
      router.replace("/");
    }
  }, [isSignedIn, isLoaded, segments]);

  return null;
}

// Разовая демотация просроченных карточек при загрузке (см. hooks/useOverdueDemotion).
function OverdueDemotionPass() {
  useOverdueDemotion();
  return null;
}

function AccountCardsProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, userId, getToken } = useAuth();
  const { user, isLoaded: userLoaded } = useUser();
  const t = useTranslations();
  // Install the token source before card synchronization mounts.
  setAuthTokenGetter(() => getToken());
  // Не блокируем загрузку Clerk белым спиннером: пусть RootLayoutNav покажет
  // свой статус, а через 10 с — экран ошибки с деталями (раньше висел вечно).
  if (userId && !userLoaded) return <ActivityIndicator />;
  return (
    <CardsProvider key={userId ?? "signed-out"} userId={userId ?? undefined}
      accountLabel={user?.primaryEmailAddress?.emailAddress ?? t.accountFallback}>
      <OverdueDemotionPass />
      {children}
    </CardsProvider>
  );
}

function TrialGate({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const { trialExpired } = useCards();
  if (!trialExpired) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: "#0f1419", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <Text style={{ color: "#ff4444", fontSize: 20, fontWeight: "bold", marginBottom: 12, textAlign: "center" }}>
        {t.planExpiredTitle}
      </Text>
      <Text style={{ color: "#aaa", fontSize: 14, textAlign: "center", lineHeight: 21 }}>
        {t.planExpiredText}
      </Text>
      <TouchableOpacity
        onPress={() => { void manualSignOut(); }}
        activeOpacity={0.85}
        style={{ marginTop: 24, borderWidth: 1, borderColor: "#444", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 32 }}
      >
        <Text style={{ color: "#f4ede0", fontSize: 15, fontWeight: "600" }}>{t.signOut}</Text>
      </TouchableOpacity>
    </View>
  );
}

// Module-level: persists across ClerkProvider remounts (e.g. after sign-out).
// Once Clerk has loaded successfully once, we never show the 10s error screen again.
let _clerkEverLoaded = false;

function RootLayoutNav() {
  const { isLoaded } = useAuth();
  const [waited, setWaited] = useState(false);
  const [, forceRender] = useState(0);
  const t = useTranslations();

  // Track if Clerk has ever successfully loaded — module-level so it survives remounts
  useEffect(() => {
    if (isLoaded && !_clerkEverLoaded) {
      reportStartup("auth-ready");
      _clerkEverLoaded = true;
      forceRender(n => n + 1); // re-render so the spinner replaces any error state
    }
  }, [isLoaded]);

  // Only start the error timer on the very first load ever
  useEffect(() => {
    if (isLoaded || _clerkEverLoaded) return;
    const t = setTimeout(() => {
      reportStartup("auth-timeout");
      setWaited(true);
    }, 10000);
    return () => clearTimeout(t);
  }, [isLoaded]);

  if (!isLoaded) {
    // If Clerk was loaded before (e.g. after sign-out), just show a spinner — no error screen
    if (_clerkEverLoaded) {
      return (
        <View style={{ flex: 1, backgroundColor: "#0f1419", alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color="#5eead4" size="large" />
        </View>
      );
    }
    if (waited) {
      // Аудит 19.12: вместо технической диагностики — человеческий текст и «Повторить».
      return (
        <View style={{ flex: 1, backgroundColor: "#0f1419", alignItems: "center", justifyContent: "center", padding: 28 }}>
          <Text style={{ color: "#f4ede0", fontSize: 20, fontWeight: "bold", marginBottom: 12, textAlign: "center" }}>
            {t.clerkOfflineTitle}
          </Text>
          <Text style={{ color: "#aaa", fontSize: 14, textAlign: "center", lineHeight: 21, marginBottom: 28 }}>
            {t.clerkOfflineText}
          </Text>
          <TouchableOpacity
            onPress={() => _triggerClerkRetry?.()}
            activeOpacity={0.85}
            style={{ backgroundColor: "#5eead4", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 40 }}
          >
            <Text style={{ color: "#0f1419", fontSize: 15, fontWeight: "700" }}>{t.retryButton}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: "#0f1419", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color="#5eead4" size="large" />
        <Text style={{ color: "#5eead4", marginTop: 12, fontSize: 13 }}>Clerk loading...</Text>
      </View>
    );
  }

  return (
    <>
      <AuthNavigationGuard />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="session" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="audio-session" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="settings" options={{ animation: "slide_from_bottom" }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [ready, setReady] = useState(false);
  const [clerkKey, setClerkKey] = useState(0);

  useEffect(() => {
    reportStartup("layout-mounted");
  }, []);

  // Wire the module-level sign-out trigger to increment clerkKey,
  // which forces ClerkProvider to unmount+remount (fresh init, no token → sign-in).
  useEffect(() => {
    _triggerSignOut = () => setClerkKey((k) => k + 1);
    _triggerClerkRetry = () => setClerkKey((k) => k + 1);
    return () => { _triggerSignOut = null; _triggerClerkRetry = null; };
  }, []);

  useEffect(() => {
    const hideSplash = () => {
      void SplashScreen.hideAsync().then(
        () => reportStartup("splash-hidden"),
        (error) => {
          reportStartup("splash-error");
          console.error("Не удалось скрыть заставку:", error);
        },
      );
    };
    if (fontsLoaded || fontError) {
      reportStartup("fonts-ready");
      setReady(true);
      hideSplash();
      return;
    }
    const timer = setTimeout(() => {
      reportStartup("font-timeout");
      setReady(true);
      hideSplash();
    }, 3000);
    return () => clearTimeout(timer);
  }, [fontsLoaded, fontError]);

  if (!ready) return null;

  return (
    <ErrorBoundary>
      <ClerkProvider
        key={clerkKey}
        publishableKey={publishableKey}
        tokenCache={tokenCache}
        proxyUrl={proxyUrl}
        appearance={{ options: { unsafe_disableDevelopmentModeWarnings: true } }}
      >
        <SafeAreaProvider>
          <ErrorBoundary>
            <QueryClientProvider client={queryClient}>
              <SettingsProvider>
                <AccountCardsProvider>
                  <TrialGate>
                    <GestureHandlerRootView>
                      <KeyboardProvider>
                        <RootLayoutNav />
                      </KeyboardProvider>
                    </GestureHandlerRootView>
                  </TrialGate>
                </AccountCardsProvider>
              </SettingsProvider>
            </QueryClientProvider>
          </ErrorBoundary>
        </SafeAreaProvider>
      </ClerkProvider>
    </ErrorBoundary>
  );
}
