import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth, useUser } from "@clerk/expo";
import { useColors } from "@/hooks/useColors";
import { collectDeviceRecovery, type DeviceRecovery } from "@/utils/deviceRecovery";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";

async function shareRecovery(packet: DeviceRecovery): Promise<void> {
  const json = JSON.stringify(packet, null, 2);
  const name = `mobile-card-recovery-${Date.now()}.json`;
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const [{ File, Paths }, Sharing] = await Promise.all([
    import("expo-file-system"), import("expo-sharing"),
  ]);
  if (!await Sharing.isAvailableAsync()) {
    throw new Error("На этом устройстве нельзя открыть меню сохранения файла. Исходная копия не изменена.");
  }
  // Document storage is persistent; keep this backup even if sharing is
  // dismissed. No existing file or card-cache key is overwritten.
  const file = new File(Paths.document, name);
  file.create();
  file.write(json);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json", UTI: "public.json",
    dialogTitle: "Сохранить копию карточек для восстановления",
  });
}

export function DeviceRecoveryExport() {
  const c = useColors();
  const { userId } = useAuth();
  const { user } = useUser();
  const [busy, setBusy] = useState(false);
  const [packet, setPacket] = useState<DeviceRecovery | null>(null);
  const [message, setMessage] = useState("");
  const active = useRef(true);
  const owner = useRef(userId);
  owner.current = userId;
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const accountLabel = user?.primaryEmailAddress?.emailAddress ?? "текущий аккаунт";

  const inspect = async () => {
    if (!userId || busy) return;
    const accountId = userId;
    setBusy(true);
    setMessage("");
    setPacket(null);
    try {
      const copy = await collectDeviceRecovery(AsyncStorage, accountId);
      if (active.current && owner.current === accountId) setPacket(copy);
    } catch (error) {
      if (active.current && owner.current === accountId) {
        setMessage(error instanceof Error ? error.message : "Не удалось прочитать старую копию. Данные не изменены.");
      }
    } finally { if (active.current) setBusy(false); }
  };

  const exportCopy = async (copy: DeviceRecovery) => {
    if (!active.current || owner.current !== copy.accountId) return;
    setBusy(true);
    try {
      await shareRecovery({ ...copy, legacyOwnerConfirmed: true });
      if (active.current && owner.current === copy.accountId) {
        setMessage("Меню сохранения открыто. Сохраните файл и прикрепите его в чат. Карточки и их состояние пока не изменены.");
      }
    } catch (error) {
      if (active.current && owner.current === copy.accountId) {
        setMessage(error instanceof Error ? error.message : "Не удалось создать файл. Карточки не изменены.");
      }
    } finally { if (active.current) setBusy(false); }
  };

  const confirmExport = () => {
    if (!packet || busy) return;
    const text = `Экспортировать эту старую копию для аккаунта ${accountLabel}? Подтвердите только если карточки принадлежат вам. Файл содержит старую и нынешнюю копии с этого телефона. Восстановление пока не выполняется.`;
    if (Platform.OS === "web") {
      if (window.confirm(text)) void exportCopy(packet);
    } else {
      Alert.alert("Это ваши карточки?", text, [
        { text: "Отмена", style: "cancel" },
        { text: "Да, сохранить копию", onPress: () => { void exportCopy(packet); } },
      ]);
    }
  };

  return (
    <View style={styles.section}>
      <Text style={[styles.heading, { color: c.mutedForeground }]}>ВОССТАНОВЛЕНИЕ С ТЕЛЕФОНА</Text>
      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={[styles.description, { color: c.foreground }]}>
          Найти старую копию, оставшуюся на этом телефоне. Это только чтение и сохранение файла — нынешние карточки не заменяются.
        </Text>
        <Pressable disabled={busy} onPress={() => { void inspect(); }}
          style={[styles.button, { borderColor: c.primary, opacity: busy ? 0.5 : 1 }]}>
          <Text style={[styles.buttonText, { color: c.primary }]}>
            {busy ? "Подождите…" : "Найти старую копию"}
          </Text>
        </Pressable>
        {packet && (
          <>
            <Text style={[styles.description, { color: c.foreground }]}>
              Найдено карточек: {packet.legacy.cards.length}. Дней повторений: {packet.legacy.reviewedDays.length}.
              {"\n"}Нынешняя копия на телефоне: {packet.currentDevice.cards.length} карточек.
              {"\n"}По этим данным ещё нельзя гарантировать, что копия относится именно к моменту до сегодняшних изменений.
            </Text>
            <Pressable disabled={busy} onPress={confirmExport}
              style={[styles.button, { borderColor: c.primary, opacity: busy ? 0.5 : 1 }]}>
              <Text style={[styles.buttonText, { color: c.primary }]}>Сохранить файл с обеими копиями</Text>
            </Pressable>
          </>
        )}
        {!!message && <Text accessibilityLiveRegion="polite" style={[styles.description, { color: c.foreground }]}>{message}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  heading: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1, paddingHorizontal: 4 },
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 14 },
  description: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21 },
  button: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 48, justifyContent: "center", alignItems: "center" },
  buttonText: { fontFamily: "Inter_600SemiBold", fontSize: 14, textAlign: "center" },
});
