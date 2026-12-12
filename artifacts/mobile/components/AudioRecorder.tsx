import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { getApiBase } from "@/utils/api";

const MAX_SECONDS = 60;

async function uploadRecording(uri: string): Promise<string> {
  const formData = new FormData();
  if (Platform.OS === "web") {
    const fetched = await fetch(uri);
    const blob = await fetched.blob();
    const ext = blob.type.includes("ogg") ? "ogg" : "webm";
    formData.append("file", blob, `recording.${ext}`);
  } else {
    formData.append("file", { uri, type: "audio/m4a", name: "recording.m4a" } as unknown as Blob);
  }
  const res = await fetch(`${getApiBase()}/audio`, { method: "POST", body: formData });
  if (!res.ok) throw new Error("Upload failed");
  const { url } = (await res.json()) as { url: string };
  return url;
}

type Props = {
  onRecorded: (url: string) => void;
  disabled?: boolean;
};

export function AudioRecorder({ onRecorded, disabled = false }: Props) {
  const c = useColors();
  const t = useTranslations();
  const [state, setState] = useState<"idle" | "recording" | "uploading">("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recordingRef = useRef(false);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
      // useAudioRecorder releases the native recorder on unmount.
      if (recordingRef.current) {
        recordingRef.current = false;
        setAudioModeAsync({ allowsRecording: false }).catch(error => console.warn("Audio mode reset failed", error));
      }
    };
  }, []);

  function clearTimer() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  async function startRecording() {
    if (startingRef.current || recordingRef.current) return;
    startingRef.current = true;
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted || !mountedRef.current) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!mountedRef.current) {
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      recorder.record();
      recordingRef.current = true;
      setState("recording");
      setSeconds(0);
      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(Math.min(elapsed, MAX_SECONDS));
        if (elapsed >= MAX_SECONDS) void stopRecording();
      }, 1000);
    } catch (error) {
      console.warn("Audio recording failed", error);
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (mountedRef.current) setState("idle");
    } finally {
      startingRef.current = false;
    }
  }

  async function stopRecording() {
    clearTimer();
    if (!recordingRef.current) return;
    recordingRef.current = false;
    setState("uploading");
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const uri = recorder.uri;
      if (uri) {
        const url = await uploadRecording(uri);
        if (mountedRef.current) onRecorded(url);
      }
    } catch (error) {
      console.warn("Audio recording upload failed", error);
    } finally {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (mountedRef.current) {
        setState("idle");
        setSeconds(0);
      }
    }
  }

  const isRecording = state === "recording";
  const isUploading = state === "uploading";
  const remaining = MAX_SECONDS - seconds;

  const isDisabled = disabled && !isRecording;

  return (
    <Pressable
      onPress={() => (isRecording ? stopRecording() : startRecording())}
      disabled={isUploading || isDisabled}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: isRecording ? "rgba(239,68,68,0.15)" : c.muted,
          borderColor: isRecording ? "rgba(239,68,68,0.4)" : "transparent",
          opacity: isUploading || isDisabled ? 0.3 : pressed ? 0.75 : 1,
        },
      ]}
    >
      {isUploading ? (
        <ActivityIndicator size="small" color={c.mutedForeground} />
      ) : isRecording ? (
        <View style={styles.row}>
          <Icon name="square" size={11} color="#ef4444" />
          <Text style={[styles.label, { color: "#ef4444" }]}>{remaining}{t.recSecondsSuffix}</Text>
        </View>
      ) : (
        <Icon name="mic" size={15} color={c.mutedForeground} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
  },
});
