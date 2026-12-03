import * as Haptics from "expo-haptics";
import React, { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { pad2 } from "@/utils/dateUtils";

type Props = {
  hour: number;
  minute: number;
  onChange: (h: number, m: number) => void;
};

type Field = "h" | "m" | null;

export function Clock({ hour, minute, onChange }: Props) {
  const c = useColors();
  const t = useTranslations();
  const [editing, setEditing] = useState<Field>(null);
  const [draft, setDraft] = useState("");
  const ref = useRef<TextInput>(null);

  useEffect(() => {
    if (editing) {
      setDraft("");
      const t = setTimeout(() => ref.current?.focus(), 30);
      return () => clearTimeout(t);
    }
  }, [editing]);

  const commit = () => {
    if (editing === "h") {
      const n = Math.max(0, Math.min(23, parseInt(draft, 10) || 0));
      onChange(n, minute);
    } else if (editing === "m") {
      const n = Math.max(0, Math.min(59, parseInt(draft, 10) || 0));
      onChange(hour, n);
    }
    setEditing(null);
  };

  const tap = (f: Field) => {
    if (Platform.OS !== "web") {
      Haptics.selectionAsync();
    }
    setEditing(f);
  };

  const renderField = (
    label: string,
    val: number,
    field: Exclude<Field, null>,
    max: number,
  ) => {
    const isEditing = editing === field;
    return (
      <Pressable onPress={() => tap(field)}>
        <View
          style={[
            styles.box,
            {
              backgroundColor: isEditing ? c.primary + "22" : c.muted,
              borderColor: isEditing ? c.primary : "transparent",
            },
          ]}
        >
          {isEditing ? (
            <TextInput
              ref={ref}
              value={draft}
              onChangeText={(v) => setDraft(v.replace(/[^0-9]/g, "").slice(0, 2))}
              onBlur={commit}
              onSubmitEditing={commit}
              keyboardType="number-pad"
              placeholder={pad2(val)}
              placeholderTextColor={c.mutedForeground}
              maxLength={2}
              style={[
                styles.digit,
                {
                  color: c.primary,
                  ...(Platform.OS === "web"
                    ? ({ outlineStyle: "none" } as object)
                    : {}),
                },
              ]}
            />
          ) : (
            <Text style={[styles.digit, { color: c.foreground }]}>
              {pad2(val)}
            </Text>
          )}
          <Text style={[styles.boxLabel, { color: c.mutedForeground }]}>
            {label}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.row}>
      {renderField(t.clockHour, hour, "h", 23)}
      <Text style={[styles.colon, { color: c.foreground }]}>:</Text>
      {renderField(t.clockMin, minute, "m", 59)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  box: {
    minWidth: 80,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: "center",
    gap: 2,
  },
  digit: {
    fontFamily: "Inter_700Bold",
    fontSize: 38,
    letterSpacing: -1,
    minWidth: 56,
    textAlign: "center",
    paddingVertical: 0,
  },
  colon: {
    fontFamily: "Inter_700Bold",
    fontSize: 36,
    marginHorizontal: 2,
  },
  boxLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    letterSpacing: 1,
  },
});
