import { DeckButton } from "@/components/DeckButton";
import { Icon } from "@/components/Icon";
import { DeviceRecoveryExport } from "@/components/DeviceRecoveryExport";
import { useCards } from "@/contexts/CardsContext";
import { type AppLanguage, type ThemeOverride, useSettings } from "@/contexts/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { APP_LANGUAGES } from "@/i18n/languages";
import { manualSignOut } from "@/app/_layout";
import { useClerk } from "@clerk/expo";
import { useRouter } from "expo-router";
import React from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type SegmentOption<T extends string> = { value: T; label: string };

function SegmentControl<T extends string>({
  options, value, onChange, accent,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  accent: string;
}) {
  const c = useColors();
  return (
    <View style={[seg.track, { backgroundColor: c.muted, borderColor: c.border }]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              seg.seg,
              active
                ? { backgroundColor: accent }
                : { backgroundColor: "transparent", opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Text style={[seg.label, { color: active ? "#fff" : c.mutedForeground }]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const seg = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: 12, borderWidth: 1, padding: 3, gap: 2 },
  seg: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
});

export default function SettingsScreen() {
  const c = useColors();
  const t = useTranslations();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { cards } = useCards();
  const { themeOverride, setThemeOverride, language, setLanguage, mirrorMode, setMirrorMode } = useSettings();
  const clerk = useClerk();

  const handleSignOut = () => {
    Alert.alert(t.signOut, undefined, [
      { text: t.cancel, style: "cancel" },
      {
        text: t.signOut,
        style: "destructive",
        onPress: async () => {
          // clerk.signOut(fn) — when first arg is a function, Clerk uses it as
          // the post-signout navigate callback instead of window.location.href.
          // Passing a no-op prevents the NotSupportedError that would otherwise
          // skip the state emit. AuthNavigationGuard handles the actual redirect.
          try {
            await clerk.signOut(async () => {});
          } catch (e) {
            console.log("[SignOut] error:", String(e));
          }
        },
      },
    ]);
  };

  const allIds = [...cards].sort((a, b) => b.createdAt - a.createdAt).map((card) => card.id);
  const webPad = Platform.OS === "web" ? 67 : 0;

  const themeOptions: SegmentOption<ThemeOverride>[] = [
    { value: "system", label: t.themeSystem },
    { value: "light", label: t.themeLight },
    { value: "dark", label: t.themeDark },
  ];

  const modeOptions: SegmentOption<"normal" | "mirror">[] = [
    { value: "normal", label: t.modeNormal },
    { value: "mirror", label: t.modeMirror },
  ];

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + webPad + 12, borderBottomColor: c.border, backgroundColor: c.background }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Icon name="chevron-left" size={22} color={c.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: c.foreground }]}>{t.settings}</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>{t.sectionAppearance}</Text>
          <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={styles.rowLeft}>
              <View style={[styles.rowIcon, { backgroundColor: c.primary + "22" }]}>
                <Icon name="sun" size={18} color={c.primary} />
              </View>
              <Text style={[styles.rowLabel, { color: c.foreground }]}>{t.theme}</Text>
            </View>
            <SegmentControl options={themeOptions} value={themeOverride} onChange={setThemeOverride} accent={c.primary} />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>{t.sectionMode}</Text>
          <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={styles.rowLeft}>
              <View style={[styles.rowIcon, { backgroundColor: c.primary + "22" }]}>
                <Icon name="layers" size={18} color={c.primary} />
              </View>
              <Text style={[styles.rowLabel, { color: c.foreground }]}>{t.mode}</Text>
            </View>
            <SegmentControl
              options={modeOptions}
              value={mirrorMode ? "mirror" : "normal"}
              onChange={(v) => setMirrorMode(v === "mirror")}
              accent={c.primary}
            />
          </View>
          <Text style={[styles.modeDesc, { color: c.mutedForeground }]}>{t.modeDesc}</Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>{t.sectionLanguage}</Text>
          <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={styles.rowLeft}>
              <View style={[styles.rowIcon, { backgroundColor: c.search + "22" }]}>
                <Icon name="tag" size={18} color={c.search} />
              </View>
              <Text style={[styles.rowLabel, { color: c.foreground }]}>{t.language}</Text>
            </View>
            <LanguagePicker language={language} setLanguage={setLanguage} />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>{t.sectionCards}</Text>
          <DeckButton
            title={t.allCards}
            subtitle={allIds.length ? t.allCardsSub : t.noCards}
            count={allIds.length}
            icon="layers"
            accent={c.all}
            disabled={allIds.length === 0}
            onPress={() =>
              router.push({ pathname: "/session", params: { ids: allIds.join(","), label: t.allCards } })
            }
          />
        </View>

        <DeviceRecoveryExport />

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>{t.sectionAccount}</Text>
          <Pressable
            onPress={handleSignOut}
            style={({ pressed }) => [
              styles.signOutRow,
              { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <View style={[styles.rowIcon, { backgroundColor: "rgba(239,68,68,0.12)" }]}>
              <Icon name="log-out" size={18} color="#ef4444" />
            </View>
            <Text style={[styles.rowLabel, { color: "#ef4444" }]}>{t.signOut}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

// Выпадающее окно выбора языка: кнопка с текущим языком открывает список всех 21.
function LanguagePicker({ language, setLanguage }: { language: AppLanguage; setLanguage: (l: AppLanguage) => void }) {
  const c = useColors();
  const t = useTranslations();
  const [open, setOpen] = React.useState(false);
  const current = APP_LANGUAGES.find((l) => l.code === language);

  return (
    <View>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [picker.btn, { backgroundColor: c.muted, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={[picker.btnText, { color: c.foreground }]}>{current?.native ?? language}</Text>
        <Text style={{ color: c.mutedForeground, fontSize: 11 }}>▼</Text>
      </Pressable>

      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={picker.modalRoot} pointerEvents="box-none">
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)}>
            <View style={picker.scrim} />
          </Pressable>
          <View style={picker.center}>
            <View style={[picker.sheet, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[picker.sheetTitle, { color: c.foreground }]}>{t.language}</Text>
              <ScrollView style={picker.list} contentContainerStyle={{ gap: 2 }}>
                {APP_LANGUAGES.map((l) => (
                  <Pressable
                    key={l.code}
                    onPress={() => { setLanguage(l.code); setOpen(false); }}
                    style={({ pressed }) => [
                      picker.item,
                      pressed && { opacity: 0.7 },
                      l.code === language && { backgroundColor: c.muted },
                    ]}
                  >
                    <Text style={[picker.itemText, { color: l.code === language ? c.primary : c.foreground }]}>
                      {l.native}
                    </Text>
                    {l.code === language && <Icon name="check" size={15} color={c.primary} />}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const picker = StyleSheet.create({
  btn: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  modalRoot: { flex: 1 },
  scrim: { flex: 1, backgroundColor: "rgba(0, 0, 0, 0.45)" },
  center: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  sheet: { width: "100%", maxWidth: 340, borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 16, textAlign: "center" },
  list: { maxHeight: 400 },
  item: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12 },
  itemText: { fontFamily: "Inter_500Medium", fontSize: 15 },
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { width: 36, alignItems: "flex-start" },
  headerTitle: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: -0.4 },
  scroll: { paddingHorizontal: 18, paddingTop: 24, gap: 28 },
  section: { gap: 10 },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1, paddingHorizontal: 4 },
  modeDesc: { fontFamily: "Inter_400Regular", fontSize: 12, paddingHorizontal: 4, lineHeight: 16 },
  row: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  signOutRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    borderRadius: 16, borderWidth: 1, padding: 14,
  },
});
