import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
export function mapHarness(file, name, initialProps, overrides = {}, componentRef = { current: null }) {
  const slots = [];
  let cursor = 0, pending = [];
  const memo = (factory, dependencies) => {
    const index = cursor++, previous = slots[index];
    if (!previous || dependencies.some((value, i) => value !== previous.dependencies[i])) slots[index] = { value: factory(), dependencies };
    return slots[index].value;
  };
  const mocks = {
    react: {
      forwardRef: render => render,
      useRef: initial => { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; },
      useState: initial => {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
        return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value; }];
      },
      useMemo: memo, useCallback: (callback, dependencies) => memo(() => callback, dependencies),
      useEffect: (effect, dependencies) => {
        const index = cursor++, previous = slots[index];
        if (!previous || !dependencies || dependencies.some((value, i) => value !== previous.dependencies?.[i])) {
          slots[index] = { dependencies, cleanup: previous?.cleanup };
          pending.push(() => { slots[index].cleanup?.(); slots[index].cleanup = effect(); });
        }
      },
      useImperativeHandle: (ref, factory, dependencies) => { ref.current = memo(factory, dependencies); },
    },
    "@expo/vector-icons": { Ionicons: "icon" },
    "react-native": {
      View: "view", Text: "text", Pressable: "button", ActivityIndicator: "spinner", ScrollView: "scroll",
      Linking: { openURL: async () => {} }, StyleSheet: { create: value => value, absoluteFill: {}, absoluteFillObject: {} },
    },
    "react-native-webview": { WebView: "webview" },
    "./open-street-map": { OpenStreetMap: "map" },
    "./map-model": require("../src/map-model.ts"),
    "./open-map-document": require("../src/open-map-document.ts"),
    "./location-data": require("../src/location-data.ts"),
    "./theme": { C: { green: "#208577", blue: "#3388dd", orange: "#ef8965" }, s: {} },
    "react-native-safe-area-context": { SafeAreaView: "safe" },
    ...overrides,
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInThisContext(`(function(exports,require){${source}\n})`)(exports, name => mocks[name] ?? require(name));
  return {
    ref: componentRef,
    render: (props = initialProps) => { cursor = 0; pending = []; return exports[name](props, componentRef); },
    flush: () => { const work = pending; pending = []; work.forEach(effect => effect()); },
    unmount: () => slots.forEach(slot => slot?.cleanup?.()),
  };
}

export function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object") return [];
  return [node, ...nodes(node.props?.children)];
}
export const findNode = (tree, type) => nodes(tree).find(node => node.type === type);
