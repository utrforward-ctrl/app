# -*- coding: utf-8 -*-
# Разовые правки мобильного приложения (удаляется воркфлоу после применения).
import json

def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()

def write(path, src):
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(src)

changed = []

# ---------- 1) session.tsx ----------
p = "artifacts/mobile/app/session.tsx"
src = read(p)

old_a = """  const idList = useMemo(
    () => (params.ids ?? "").split(",").filter(Boolean),
    [params.ids],
  );"""
new_a = """  const idListParam = useMemo(
    () => (params.ids ?? "").split(",").filter(Boolean),
    [params.ids],
  );
  // Очередь сессии — состояние: «Не помню» переносит карточку в конец очереди.
  const [idList, setIdList] = useState<string[]>(() => idListParam);"""

old_b = """  const mirrorUsedRef = useRef(false);
  const [blockedToast, setBlockedToast] = useState(false);
  const showBlocked = useCallback(() => {
    setBlockedToast(true);
  }, []);
  const hideBlocked = useCallback(() => {
    setBlockedToast(false);
  }, []);"""
new_b = """  const mirrorUsedRef = useRef(false);
  // «Помню» учитывается один раз за сессию; «Не помню» возвращает карточку в конец сессии (тоже один раз).
  const rememberedRef = useRef<Set<string>>(new Set());
  const requeuedRef = useRef<Set<string>>(new Set());
  const [blockedToast, setBlockedToast] = useState(false);
  const [repeatToast, setRepeatToast] = useState(false);
  const showBlocked = useCallback(() => {
    setBlockedToast(true);
    setRepeatToast(false);
  }, []);
  const hideBlocked = useCallback(() => {
    setBlockedToast(false);
    setRepeatToast(false);
  }, []);"""

old_c = """  const handleRemember = () => {
    if (mirrorMode) mirrorUsedRef.current = true;
    if (!isBrowseMode && !mirrorMode) { updateCard(card.id, applyRemember(card)); recordReviewDay(); }
    setSessionStats(s => ({ ...s, remember: s.remember + 1 }));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    goNext();
  };"""
new_c = """  const handleRemember = () => {
    if (rememberedRef.current.has(card.id)) {
      // Повторное «Помню» в той же сессии прогресс не меняет.
      setRepeatToast(true);
      setBlockedToast(false);
      return;
    }
    rememberedRef.current.add(card.id);
    if (mirrorMode) mirrorUsedRef.current = true;
    if (!isBrowseMode && !mirrorMode) { updateCard(card.id, applyRemember(card)); recordReviewDay(); }
    setSessionStats(s => ({ ...s, remember: s.remember + 1 }));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    goNext();
  };"""

old_d = """  const handleForget = () => {
    if (mirrorMode) mirrorUsedRef.current = true;
    if (!isBrowseMode && !mirrorMode) { updateCard(card.id, applyForget(card)); recordReviewDay(); }
    setSessionStats(s => ({ ...s, forget: s.forget + 1 }));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    goNext();
  };"""
new_d = """  const handleForget = () => {
    if (mirrorMode) mirrorUsedRef.current = true;
    if (!isBrowseMode && !mirrorMode) { updateCard(card.id, applyForget(card)); recordReviewDay(); }
    setSessionStats(s => ({ ...s, forget: s.forget + 1 }));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (!isBrowseMode && !mirrorMode && !isNewFlow && !requeuedRef.current.has(card.id)) {
      // «Не помню»: карточка переносится в конец этой же сессии и показывается в конце (один раз за сессию).
      requeuedRef.current.add(card.id);
      setIdList(q => [...q, card.id]);
      setIndex(i => i + 1);
      return;
    }
    goNext();
  };"""

old_e = """      {blockedToast ? (
        <View style={[styles.blockedToast, { bottom: insets.bottom + 120, backgroundColor: c.card, borderColor: "#d97706" }]} pointerEvents="none">
          <Text style={[styles.blockedToastText, { color: "#d97706" }]}>{t.mirrorReadonlyHint}</Text>
        </View>
      ) : null}"""
new_e = old_e + """
      {repeatToast ? (
        <View style={[styles.blockedToast, { bottom: insets.bottom + 120, backgroundColor: c.card, borderColor: c.primary }]} pointerEvents="none">
          <Text style={[styles.blockedToastText, { color: c.foreground }]}>{t.rememberRepeatHint}</Text>
        </View>
      ) : null}"""

for old, new in [(old_a, new_a), (old_b, new_b), (old_c, new_c), (old_d, new_d), (old_e, new_e)]:
    assert src.count(old) == 1, ("session.tsx anchor", old[:60])
    src = src.replace(old, new)
write(p, src)
changed.append(p)

# ---------- 2) translations.ts: тип ----------
p = "artifacts/mobile/i18n/translations.ts"
src = read(p)
old = "  mirrorBadgeHint: string;"
assert src.count(old) == 1, "translations.ts type anchor"
src = src.replace(old, old + "\n  rememberRepeatHint: string;")
write(p, src)
changed.append(p)

# ---------- 3) языковые файлы: 21 язык ----------
HINT = {
  "ru": "Кнопка не изменяет прогресс при повторном нажатии в одной сессии.",
  "en": "The button does not change progress when pressed again in the same session.",
  "es": "El botón no cambia el progreso al pulsarlo de nuevo en la misma sesión.",
  "pt": "O botão não altera o progresso ao ser pressionado novamente na mesma sessão.",
  "de": "Die Schaltfläche ändert den Fortschritt bei erneutem Drücken in derselben Sitzung nicht.",
  "fr": "Le bouton ne modifie pas la progression lorsqugil est pressé à nouveau dans la même session.",
  "ja": "同じセッションで再度押しても、ボタンは進捗を変更しません。",
  "tr": "Düğme, aynı oturumda tekrar basıldığında ilerlemeyi değiştirmez.",
  "ko": "같은 세션에서 다시 눌러도 버튼은 진행률을 변경하지 않습니다.",
  "hi": "एक ही सत्र में दोबारा दबाने पर बटन प्रगति नहीं बदलता।",
  "it": "Il pulsante non modifica i progressi quando viene premuto di nuovo nella stessa sessione.",
  "pl": "Przycisk nie zmienia postępu po ponownym naciśnięciu w tej samej sesji.",
  "uk": "Кнопка не змінює прогрес при повторному натисканні в одній сесії.",
  "nl": "De knop verandert de voortgang niet als je hem in dezelfde sessie opnieuw indrukt.",
  "ro": "Butonul nu modifică progresul când este apăsat din nou în aceeași sesiune.",
  "ar": "لا يغيّر الزر التقدم عند الضغط عليه مجددًا في نفس الجلسة.",
  "sh": "Dugme ne menja napredak kada se ponovo pritisne u istoj sesiji.",
  "el": "Το κουμπί δεν αλλάζει την πρόοδο όταν πατιέται ξανά στην ίδια συνεδρία.",
  "cs": "Tlačítko při opakovaném stisknutí ve stejné relaci průběh nemění.",
  "sv": "Knappen ändrar inte framstegen när den trycks igen i samma session.",
  "hu": "A gomb nem módosítja a haladást, ha ugyanabban a munkamenetben újra megnyom¡.",
}
FILES = {
  "artifacts/mobile/i18n/translations-ru.ts": ["ru"],
  "artifacts/mobile/i18n/translations-en.ts": ["en"],
  "artifacts/mobile/i18n/translations-es.ts": ["es"],
  "artifacts/mobile/i18n/translations-extra-1.ts": ["pt", "de", "fr"],
  "artifacts/mobile/i18n/translations-extra-2.ts": ["ja", "tr", "ko"],
  "artifacts/mobile/i18n/translations-extra-3.ts": ["hi", "it", "pl"],
  "artifacts/mobile/i18n/translations-extra-4.ts": ["uk", "nl", "ro"],
  "artifacts/mobile/i18n/translations-extra-5.ts": ["ar", "sh", "el"],
  "artifacts/mobile/i18n/translations-extra-6.ts": ["cs", "sv", "hu"],
}
for path, langs in FILES.items():
    src = read(path)
    for lang in langs:
        marker = "export const " + lang + ": Translations = {"
        assert src.count(marker) == 1, (path, lang, "marker")
        i = src.index(marker)
        j = src.index("\n};", i)
        line = "  rememberRepeatHint: " + json.dumps(HINT[lang], ensure_ascii=False) + ","
        src = src[:j] + "\n" + line + src[j:]
    write(path, src)
    changed.append(path)

print("APP FIXES OK:", ", ".join(changed))
