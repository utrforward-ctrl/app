import { AudioRecorder } from "@/components/AudioRecorder";
import { Calendar } from "@/components/Calendar";
import { EditableText } from "@/components/EditableText";
import { Icon } from "@/components/Icon";
import { Presets } from "@/components/Presets";
import { TagInput } from "@/components/TagInput";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { formatShort } from "@/utils/dateUtils";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";

const AUDIO_URL_RE = /\/api\/audio\/[A-Za-z0-9._-]+\.(?:mp3|ogg|wav|m4a|aac|webm|opus)/g;
const MAX_AUDIO = 3;
function countAudio(text: string): number {
  return (text.match(AUDIO_URL_RE) ?? []).length;
}

type Props = {
  front: string;
  back: string;
  tags: string[];
  scenario?: string;
  reviewAt: number;
  createdAt: number;
  onChangeFront: (v: string) => void;
  onChangeBack: (v: string) => void;
  onChangeTags: (v: string[]) => void;
  onChangeScenario?: (v: string) => void;
  onChangeReviewAt: (ms: number) => void;
  flipped: boolean;
  onFlip: (next: boolean) => void;
  isNew?: boolean;
  showSchedule?: boolean;
  endEditingSignal?: number;
  onEditingChange?: (editing: boolean) => void;
  mirror?: boolean;
  onBlocked?: () => void;
};

export function FlipCard({
  front,
  back,
  tags,
  scenario,
  reviewAt,
  createdAt,
  onChangeFront,
  onChangeBack,
  onChangeTags,
  onChangeScenario,
  onChangeReviewAt,
  flipped,
  onFlip,
  isNew = false,
  showSchedule = false,
  endEditingSignal,
  onEditingChange,
  mirror = false,
  onBlocked,
}: Props) {
  const c = useColors();
  const t = useTranslations();
  const [reviewDraft, setReviewDraft] = useState(() => Math.max(reviewAt, Date.now()));
  const [tagInputActive, setTagInputActive] = useState(false);
  const frontText = mirror ? back : front;
  const backText = mirror ? front : back;

  useEffect(() => {
    setReviewDraft(Math.max(reviewAt, Date.now()));
  }, [reviewAt]);

  const setYMD = (y: number, mo: number, day: number) => {
    const next = new Date(reviewDraft);
    next.setFullYear(y, mo, day);
    next.setHours(0, 0, 0, 0);
    setReviewDraft(next.getTime());
    onChangeReviewAt(next.getTime());
  };

  const flip = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    }
    onFlip(!flipped);
  };

  if (!flipped) {
    return (
      <KeyboardAwareScrollViewCompat
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        enabled={!tagInputActive}
      >
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.frontHeader}>
            <View style={[styles.tagPill, { backgroundColor: c.muted }]}>
              <Icon name="clock" size={11} color={c.mutedForeground} />
              <Text style={[styles.tagPillText, { color: c.mutedForeground }]}>
                {t.formatCreated(createdAt)}
              </Text>
            </View>
          </View>

          <View style={styles.frontBody}>
            <EditableText
              key="front"
              endEditingSignal={endEditingSignal}
              onEditingChange={onEditingChange}
              value={frontText}
              onChange={onChangeFront}
              readOnly={mirror}
              onBlocked={onBlocked}
              placeholder={mirror ? t.placeholderBackEdit : isNew ? t.placeholderFrontNew : t.placeholderFrontEdit}
              fontSize={26}
              align="center"
              fontFamily="Inter_600SemiBold"
              startEditing={isNew && front.length === 0}
            />
          </View>

          {!mirror && (
            <View style={styles.recorderRow}>
              <AudioRecorder
                disabled={countAudio(front) >= MAX_AUDIO}
                onRecorded={(url) => onChangeFront(front ? front + "\n" + url : url)}
              />
            </View>
          )}

          <Pressable
            onPress={flip}
            style={({ pressed }) => [
              styles.flipBtn,
              { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
            ]}
          >
            <Icon name="rotate-cw" size={16} color={c.primaryForeground} />
            <Text style={[styles.flipBtnText, { color: c.primaryForeground }]}>
              {t.showAnswer}
            </Text>
          </Pressable>

          <View style={styles.tagsArea}>
            {mirror ? (
              <View style={styles.staticTags}>
                {tags.map((tag) => (
                  <Pressable key={tag} onPress={onBlocked} style={[styles.tagPill, { backgroundColor: c.muted }]}>
                    <Text style={[styles.tagPillText, { color: c.mutedForeground }]}>{tag}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <TagInput tags={tags} onChange={onChangeTags} onEditingChange={setTagInputActive} />
            )}
          </View>
          <ScenarioRow scenario={scenario} onChange={onChangeScenario} c={c} t={t} mirror={mirror} onBlocked={onBlocked} />
        </View>
      </KeyboardAwareScrollViewCompat>
    );
  }

  return (
    <KeyboardAwareScrollViewCompat
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      enabled={!tagInputActive}
    >
      <View style={[styles.card, styles.back, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={styles.backHeader}>
          <View style={styles.backHeaderLeft}>
            {!mirror && (
              <View style={[styles.tagPill, { backgroundColor: c.muted }]}>
                <Icon name="check-circle" size={11} color={c.primary} />
                <Text style={[styles.tagPillText, { color: c.foreground }]}>
                  {t.answerLabel}
                </Text>
              </View>
            )}
            <View style={[styles.tagPill, { backgroundColor: c.muted }]}>
              <Icon name="clock" size={11} color={c.mutedForeground} />
              <Text style={[styles.tagPillText, { color: c.mutedForeground }]}>
                {t.formatCreated(createdAt)}
              </Text>
            </View>
          </View>
          <Pressable onPress={flip} hitSlop={10} style={[styles.miniFlip, { backgroundColor: c.muted }]}>
            <Icon name="rotate-ccw" size={14} color={c.foreground} />
          </Pressable>
        </View>

        <View style={styles.answerBlock}>
          <EditableText
            key="back"
            endEditingSignal={endEditingSignal}
            onEditingChange={onEditingChange}
            value={backText}
            onChange={onChangeBack}
            readOnly={mirror}
            onBlocked={onBlocked}
            placeholder={mirror ? t.placeholderFrontEdit : isNew ? t.placeholderBackNew : t.placeholderBackEdit}
            fontSize={20}
            align="center"
            fontFamily="Inter_500Medium"
            startEditing={isNew && back.length === 0}
          />
        </View>

        {!mirror && (
          <View style={styles.recorderRow}>
            <AudioRecorder
              disabled={countAudio(back) >= MAX_AUDIO}
              onRecorded={(url) => onChangeBack(back ? back + "\n" + url : url)}
            />
          </View>
        )}

        {showSchedule && (
          <>
            <View style={[styles.divider, { backgroundColor: c.border }]} />

            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>
                {t.nextReview}
              </Text>
              <Text style={[styles.dateTitle, { color: c.foreground }]}>
                {formatShort(reviewDraft)}
              </Text>
            </View>

            <Calendar selected={reviewDraft} onSelect={setYMD} />

            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>
                {t.quickSet}
              </Text>
              <Presets
                baseMs={Date.now()}
                hour={9}
                minute={0}
                onApply={(ms) => {
                  setReviewDraft(ms);
                  onChangeReviewAt(ms);
                }}
              />
            </View>
          </>
        )}

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        {mirror ? (
          <View style={styles.staticTags}>
            {tags.map((tag) => (
              <Pressable key={tag} onPress={onBlocked} style={[styles.tagPill, { backgroundColor: c.muted }]}>
                <Text style={[styles.tagPillText, { color: c.mutedForeground }]}>{tag}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <TagInput tags={tags} onChange={onChangeTags} onEditingChange={setTagInputActive} />
        )}
        <ScenarioRow scenario={scenario} onChange={onChangeScenario} c={c} t={t} mirror={mirror} onBlocked={onBlocked} />
      </View>
    </KeyboardAwareScrollViewCompat>
  );
}

function ScenarioRow({
  scenario,
  onChange,
  c,
  t,
  mirror,
  onBlocked,
}: {
  scenario?: string;
  onChange?: (v: string) => void;
  c: ReturnType<typeof useColors>;
  t: ReturnType<typeof useTranslations>;
  mirror?: boolean;
  onBlocked?: () => void;
}) {
  if (mirror) {
    return (
      <View style={scenarioStyles.row}>
        <Icon name="film" size={13} color={c.mutedForeground} />
        <Pressable onPress={onBlocked} hitSlop={6} style={scenarioStyles.staticWrap}>
          <Text
            style={[scenarioStyles.staticText, { color: scenario ? c.foreground : c.mutedForeground }]}
            numberOfLines={2}
          >
            {scenario || t.scenarioPlaceholder}
          </Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={scenarioStyles.row}>
      <Icon name="film" size={13} color={c.mutedForeground} />
      <TextInput
        value={scenario ?? ""}
        onChangeText={v => onChange?.(v)}
        placeholder={t.scenarioPlaceholder}
        placeholderTextColor={c.mutedForeground}
        style={[scenarioStyles.input, { color: c.foreground, borderColor: c.border }]}
      />
    </View>
  );
}

const scenarioStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  input: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  staticWrap: { flex: 1 },
  staticText: { fontFamily: "Inter_400Regular", fontSize: 12 },
});

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 16, minHeight: 420 },
  back: { minHeight: undefined },
  frontHeader: { flexDirection: "row", justifyContent: "center" },
  frontBody: { flex: 1, minHeight: 200, justifyContent: "center", alignItems: "center", paddingVertical: 20 },
  backHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  miniFlip: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  answerBlock: { paddingVertical: 12, minHeight: 80, justifyContent: "center" },
  tagPill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  tagPillText: { fontFamily: "Inter_500Medium", fontSize: 11, letterSpacing: 0.2 },
  flipBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, borderRadius: 14 },
  flipBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  tagsArea: { minHeight: 30 },
  staticTags: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  recorderRow: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 2 },
  divider: { height: StyleSheet.hairlineWidth },
  section: { gap: 4, alignItems: "center" },
  sectionLabel: { fontFamily: "Inter_500Medium", fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" },
  dateTitle: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.3 },
});
