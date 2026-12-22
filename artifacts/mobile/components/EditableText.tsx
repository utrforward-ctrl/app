import React, { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";

import { getApiBase } from "@/utils/api";
import { requestAudioPlay } from "@/contexts/CardsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";

const AUDIO_RE = /\.(mp3|ogg|wav|m4a|aac|webm|opus)(\?[^\s]*)?$/i;

function resolveAudioUrl(url: string): string {
  if (url.startsWith("http")) return url;
  if (url.startsWith("/api/")) return getApiBase() + url.slice("/api".length);
  return url;
}
function isAudioUrl(url: string): boolean {
  return AUDIO_RE.test(url);
}

let currentSound: AudioPlayer | null = null;
let currentUrl: string | null = null;
let currentSetPlaying: React.Dispatch<React.SetStateAction<string | null>> | null = null;
let audioRequest = 0;

function releaseCurrentAudio() {
  const sound = currentSound;
  currentSound = null;
  currentUrl = null;
  currentSetPlaying?.(null);
  currentSetPlaying = null;
  sound?.remove();
}

async function toggleAudio(
  url: string,
  setPlaying: React.Dispatch<React.SetStateAction<string | null>>,
) {
  const stopOnly = currentUrl === url && !!currentSound;
  const request = ++audioRequest;
  releaseCurrentAudio();
  if (stopOnly) return;
  currentUrl = url;
  currentSetPlaying = setPlaying;
  setPlaying(url);
  try {
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    if (request !== audioRequest) return;
    const sound = createAudioPlayer({ uri: url });
    currentSound = sound;
    sound.addListener("playbackStatusUpdate", (status) => {
      if (currentSound !== sound) return;
      if (status.didJustFinish || status.error) {
        if (status.error) console.warn("Audio playback failed", status.error);
        releaseCurrentAudio();
      }
    });
    sound.play();
  } catch (error) {
    console.warn("Audio playback failed", error);
    if (request === audioRequest) releaseCurrentAudio();
  }
}

type Part = { type: "text" | "url"; value: string };

function truncateUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.host;
    const rest = u.pathname && u.pathname !== "/" ? u.pathname.slice(1) : "";
    if (!rest) return host;
    if (rest.length <= 3) return `${host}/${rest}`;
    return `${host}/${rest.slice(0, 3)}…`;
  } catch {
    const clean = url.replace(/^https?:\/\//, "");
    return clean.length > 20 ? clean.slice(0, 20) + "…" : clean;
  }
}

function splitWithUrls(text: string): Part[] {
  const parts: Part[] = [];
  let lastIndex = 0;
  const regex = /(?:https?:\/\/[^\s]+|\/api\/audio\/[A-Za-z0-9._-]+\.(?:mp3|ogg|wav|m4a|aac|webm|opus))/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: "url", value: match[0] });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", value: text.slice(lastIndex) });
  }
  return parts;
}

type Props = {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  fontSize?: number;
  align?: "left" | "center";
  fontFamily?: string;
  color?: string;
  startEditing?: boolean;
  endEditingSignal?: number;
  onEditingChange?: (editing: boolean) => void;
  readOnly?: boolean;
  onBlocked?: () => void;
};

export function EditableText({
  value,
  onChange,
  placeholder,
  multiline = true,
  maxLength = 3000,
  fontSize = 22,
  align = "center",
  fontFamily = "Inter_500Medium",
  color,
  startEditing = false,
  endEditingSignal = 0,
  onEditingChange,
  readOnly = false,
  onBlocked,
}: Props) {
  const c = useColors();
  const t = useTranslations();
  const resolvedPlaceholder = placeholder ?? t.tapToEnter;
  const [editing, setEditing] = useState(startEditing && !readOnly);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState(false);
  const ref = useRef<TextInput>(null);
  const previousEndSignal = useRef(endEditingSignal);

  useEffect(() => {
    onEditingChange?.(editing);
  }, [editing, onEditingChange]);

  useEffect(() => {
    if (previousEndSignal.current === endEditingSignal) return;
    previousEndSignal.current = endEditingSignal;
    setEditing(false);
    ref.current?.blur();
  }, [endEditingSignal]);

  useEffect(() => {
    if (!editing || Platform.OS === "web") return;
    // Android handles Back while the keyboard is open before BackHandler.
    const subscription = Keyboard.addListener("keyboardDidHide", () => {
      setEditing(false);
      ref.current?.blur();
    });
    return () => subscription.remove();
  }, [editing]);

  useEffect(() => () => {
    if (currentSetPlaying === setPlayingUrl) {
      ++audioRequest;
      releaseCurrentAudio();
    }
  }, []);

  useEffect(() => {
    if (editing) {
      const t = setTimeout(() => ref.current?.focus(), 30);
      return () => clearTimeout(t);
    }
  }, [editing]);

  if (editing) {
    return (
      <View style={styles.wrap}>
        <TextInput
          testID="editable-card-text"
          ref={ref}
          value={value}
          onChangeText={(v) =>
            onChange(maxLength ? v.slice(0, maxLength) : v)
          }
          onBlur={() => setEditing(false)}
          placeholder={resolvedPlaceholder}
          placeholderTextColor={c.mutedForeground}
          multiline={multiline}
          maxLength={maxLength}
          style={[
            styles.text,
            {
              color: color ?? c.foreground,
              fontSize,
              textAlign: align,
              fontFamily,
              minHeight: fontSize * 1.6,
              ...(Platform.OS === "web"
                ? ({ outlineStyle: "none" } as object)
                : {}),
            },
          ]}
        />
        <View style={styles.editToolbar}>
          <Text style={[styles.counter, { color: c.mutedForeground }]}>
            {value.length}/{maxLength}
          </Text>
          <Pressable
            testID="finish-card-edit"
            accessibilityRole="button"
            accessibilityLabel={t.finishEditing}
            onPress={() => {
              setEditing(false);
              ref.current?.blur();
              Keyboard.dismiss();
            }}
            style={({ pressed }) => [
              styles.doneButton,
              { borderColor: c.primary, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Text style={[styles.doneText, { color: c.primary }]}>{t.finishEditing}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!value) {
    return (
      <Pressable onPress={readOnly ? onBlocked : () => setEditing(true)} style={styles.wrap}>
        <Text
          style={[
            styles.text,
            {
              color: c.mutedForeground,
              fontSize,
              textAlign: align,
              fontFamily,
              fontStyle: "italic",
            },
          ]}
        >
          {resolvedPlaceholder}
        </Text>
      </Pressable>
    );
  }

  const parts = splitWithUrls(value);
  const linkFontSize = Math.round(fontSize * 0.5);

  return (
    <Pressable onPress={readOnly ? onBlocked : () => setEditing(true)} style={styles.wrap}>
      <Text
        style={[
          styles.text,
          {
            color: color ?? c.foreground,
            fontSize,
            textAlign: align,
            fontFamily,
          },
        ]}
      >
        {parts.map((part, i) => {
          if (part.type !== "url") return <Text key={i}>{part.value}</Text>;
          if (isAudioUrl(part.value)) {
            const resolvedUrl = resolveAudioUrl(part.value);
            const playing = playingUrl === resolvedUrl;
            return (
              <Text
                key={i}
                onPress={(e) => {
                  e.stopPropagation();
                  requestAudioPlay(resolveAudioUrl(part.value)).then((allowed) => {
                    if (allowed === "denied") {
                      setLimitNotice(true);
                      setTimeout(() => setLimitNotice(false), 4000);
                      return;
                    }
                    toggleAudio(resolveAudioUrl(part.value), setPlayingUrl);
                  });
                }}
                style={{
                  color: "#a78bfa",
                  fontSize: linkFontSize,
                  fontFamily: "Inter_400Regular",
                }}
              >
                {playing ? ` ⏹ ${t.stopBtn} ` : ` ▶ ${t.listenBtn} `}
              </Text>
            );
          }
          return (
            <Text
              key={i}
              onPress={(e) => {
                e.stopPropagation();
                Linking.openURL(part.value);
              }}
              style={{
                color: "#3b82f6",
                textDecorationLine: "underline",
                fontSize: linkFontSize,
                fontFamily: "Inter_400Regular",
              }}
            >
              {truncateUrl(part.value)}
            </Text>
          );
        })}
        {limitNotice ? (
          <Text style={{ color: "#ff4444", fontSize: linkFontSize, fontFamily: "Inter_400Regular" }}>
            {" "}
            {t.audioLimit}
          </Text>
        ) : null}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    paddingHorizontal: 4,
  },
  text: {
    width: "100%",
    lineHeight: undefined,
  },
  counter: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "right",
    marginTop: 4,
  },
  editToolbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    gap: 12,
  },
  doneButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 10,
  },
  doneText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
});
