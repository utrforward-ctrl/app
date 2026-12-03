// Exercise actual components with synthetic hooks/native events; no user data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function harness(filename, mocks) {
  const slots = [];
  let cursor = 0, dirty = false, tree, props = {};
  let effects = [];
  const react = {
    createElement(type, props, ...children) {
      if (type === "TextInput" && props.ref) {
        props.ref.current = { focus() {}, blur() {} };
      }
      return { type, props: props ?? {}, children };
    },
    useState(initial) {
      const i = cursor++;
      if (!slots[i]) slots[i] = { value: typeof initial === "function" ? initial() : initial };
      return [slots[i].value, next => {
        const value = typeof next === "function" ? next(slots[i].value) : next;
        if (!Object.is(value, slots[i].value)) { slots[i].value = value; dirty = true; }
      }];
    },
    useRef(value) {
      const i = cursor++;
      return (slots[i] ??= { current: value });
    },
    useEffect(fn, deps) {
      const i = cursor++;
      if (!slots[i] || deps.some((value, n) => !Object.is(value, slots[i].deps[n]))) {
        const previous = slots[i];
        slots[i] = { deps };
        effects.push(() => {
          previous?.cleanup?.();
          slots[i].cleanup = fn();
        });
      }
    },
    useMemo(fn, deps) {
      const i = cursor++;
      if (!slots[i] || deps.some((value, n) => !Object.is(value, slots[i].deps[n]))) {
        slots[i] = { deps, value: fn() };
      }
      return slots[i].value;
    },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
  };
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(output, {
    module, exports: module.exports,
    require(name) {
      if (name === "react") return { __esModule: true, default: react, ...react };
      if (name in mocks) return mocks[name];
      throw new Error("Unmocked import: " + name);
    },
    setTimeout: () => 1, clearTimeout() {}, console,
  }, { filename });
  const component = module.exports.default ?? module.exports.EditableText;
  function render(nextProps = props) {
    props = nextProps;
    let passes = 0;
    do {
      assert.ok(++passes < 15, "effects should converge");
      dirty = false; cursor = 0; effects = [];
      tree = component(props);
      effects.forEach(fn => fn());
    } while (dirty);
    return tree;
  }
  return {
    render,
    act(fn) { fn(); return render(); },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
    find(predicate) {
      function visit(node) {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.map(visit).find(Boolean);
        if (predicate(node)) return node;
        return node.children?.map(visit).find(Boolean);
      }
      return visit(tree);
    },
  };
}

const keyboardListeners = new Set();
const backListeners = new Set();
let dismissals = 0;
const native = {
  Platform: { OS: "android" },
  Keyboard: {
    dismiss() { dismissals++; },
    addListener(event, fn) {
      assert.equal(event, "keyboardDidHide");
      keyboardListeners.add(fn);
      return { remove: () => keyboardListeners.delete(fn) };
    },
  },
  BackHandler: {
    addEventListener(event, fn) {
      assert.equal(event, "hardwareBackPress");
      backListeners.add(fn);
      return { remove: () => backListeners.delete(fn) };
    },
  },
  StyleSheet: { create: styles => styles },
};
for (const name of ["View", "Text", "TextInput", "Pressable", "ScrollView"]) native[name] = name;
const common = {
  "react-native": native,
  "@/hooks/useColors": { useColors: () => ({ primary: "#123", foreground: "#123" }) },
  "@/hooks/useTranslations": { useTranslations: () => ({
    finishEditing: "Готово", tapToEnter: "Text", scheduleLabel: () => "synthetic",
  }) },
};
let changedValue, editing;
const editor = harness(path.resolve(__dirname, "../components/EditableText.tsx"), {
  ...common,
  "expo-audio": {},
  "@/utils/api": { getApiBase: () => "https://synthetic.invalid/api" },
});
const editorProps = {
  value: "synthetic /api/audio/abc123.wav",
  onChange: value => { changedValue = value; },
  onEditingChange: value => { editing = value; },
  endEditingSignal: 0,
};
editor.render(editorProps);
editor.act(() => editor.find(node => node.type === "Pressable").props.onPress());
assert.equal(editing, true);
editor.act(() => editor.find(node => node.type === "TextInput").props.onChangeText("edited"));
assert.equal(changedValue, "edited");
editor.act(() => editor.find(node => node.props.testID === "finish-card-edit").props.onPress());
assert.equal(editing, false);
assert.equal(editor.find(node => node.type === "TextInput"), undefined);
assert.ok(editor.find(node => node.children?.includes(" ▶ Слушать ")), "audio view restored");
editor.act(() => editor.find(node => node.type === "Pressable").props.onPress());
editor.act(() => [...keyboardListeners].forEach(fn => fn()));
assert.equal(editing, false, "native keyboard Back ends editing");
editor.act(() => editor.find(node => node.type === "Pressable").props.onPress());
editor.render({ ...editorProps, endEditingSignal: 1 });
assert.equal(editing, false, "header/hardware exit signal ends editing");
editor.unmount();
assert.equal(keyboardListeners.size, 0);

let exits = 0;
const session = harness(path.resolve(__dirname, "../app/session.tsx"), {
  ...common,
  "@/components/Icon": { Icon: "Icon" },
  "@/components/FlipCard": { FlipCard: "FlipCard" },
  "@/contexts/CardsContext": { useCards: () => ({
    cards: [{ id: "a", front: "a", tags: [] }, { id: "b", front: "b", tags: [] }],
    updateCard() { throw new Error("Exiting editing must not update/review cards"); },
    recordReviewDay() { throw new Error("Exiting editing must not record a review"); },
  }) },
  "@/utils/srsUtils": {},
  "expo-haptics": {},
  "expo-router": {
    Stack: { Screen: "Stack.Screen" },
    useLocalSearchParams: () => ({ ids: "a,b", isBrowse: "1" }),
    useRouter: () => ({ replace() { exits++; } }),
  },
  "react-native-keyboard-controller": { KeyboardAvoidingView: "KeyboardAvoidingView" },
  "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
});
session.render();
const cardNode = () => session.find(node => node.type === "FlipCard");
const headerBack = () => session.find(node => node.props.testID === "session-back");
session.act(() => cardNode().props.onEditingChange(true));
assert.equal(backListeners.size, 1);
session.act(() => { assert.equal([...backListeners][0](), true); });
assert.equal(exits, 0, "hardware Back stays in deck");
assert.equal(backListeners.size, 0, "normal Back no longer intercepted");
assert.equal(cardNode().props.endEditingSignal, 1);
session.act(() => cardNode().props.onEditingChange(true));
session.act(() => headerBack().props.onPress());
assert.equal(exits, 0, "header Back first ends editing");
assert.equal(cardNode().props.endEditingSignal, 2);
session.act(() => cardNode().props.onEditingChange(true));
session.act(() => session.find(node => node.type === "Pressable" &&
  node.children?.some(child => child?.type === "Icon" && child.props.name === "skip-forward")
).props.onPress());
assert.equal(cardNode().props.key, "b", "next card has its own editor instance");
assert.equal(backListeners.size, 0, "next card is not in editing mode");
session.act(() => session.find(node => node.type === "Pressable" &&
  node.props.disabled !== undefined &&
  node.children?.some(child => child?.type === "Icon" && child.props.name === "chevron-left")
).props.onPress());
assert.equal(cardNode().props.key, "a", "previous card also remounts readonly");
assert.equal(backListeners.size, 0);
session.act(() => headerBack().props.onPress());
assert.equal(exits, 1, "second header Back exits");
assert.ok(dismissals >= 3);
session.unmount();
console.log("PASS: Done, restored audio view, keyboard Back, hardware/header Back, next/previous isolation, listener cleanup; no review/data writes.");
