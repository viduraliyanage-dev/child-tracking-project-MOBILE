import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

function compile(file, mocks) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInThisContext(`(function(exports,require){${source}\n})`)(exports, name => mocks[name] ?? require(name));
  return exports;
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness(readProfile) {
  const state = [], effects = [], history = [];
  let cursor = 0, changed, signouts = 0;
  const auth = { currentUser: null };
  const nextUser = { uid: "parent-uid" };
  const mocks = {
    react: {
      createContext: () => ({ Provider: "provider" }),
      useState: initial => {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], value => { state[index] = value; history.push(value); }];
      },
      useRef: initial => {
        const index = cursor++;
        if (!(index in state)) state[index] = { current: initial };
        return state[index];
      },
      useEffect: effect => effects.push(effect),
    },
    "firebase/auth": {
      onAuthStateChanged: (_, callback) => { changed = callback; return () => {}; },
      signInWithEmailAndPassword: async (_, email) => {
        assert.equal(email, "parent@example.com");
        auth.currentUser = nextUser;
        await changed(nextUser);
        return { user: nextUser };
      },
      signOut: async () => { signouts++; auth.currentUser = null; await changed(null); },
    },
    "firebase/database": {
      ref: (_, path) => path,
      get: async path => {
        const value = await readProfile(path.split("/")[1]);
        return { val: () => value };
      },
    },
    "./firebase": { auth, db: {} },
  };
  const { AuthProvider } = compile("../src/auth.tsx", mocks);
  const render = () => { cursor = 0; return AuthProvider({ children: null }).props.value; };
  render();
  const cleanup = effects[0]();
  return {
    render, history, cleanup,
    restore: user => { auth.currentUser = user; return changed(user); },
    get signouts() { return signouts; },
  };
}

test("parent login publishes only the verified parent session and clears an old driver ID", async () => {
  const h = harness(uid => uid === "driver-uid"
    ? { role: "driver", driverId: "DRV-001" } : { role: "parent", driverId: "stale-driver-id" });
  await h.restore({ uid: "driver-uid" });
  assert.equal(h.render().role, "driver");
  await h.render().login(" Parent@Example.com ", "password", "parent");
  assert.equal(h.render().user.uid, "parent-uid");
  assert.equal(h.render().role, "parent");
  assert.equal(h.render().driverId, undefined);
  for (const session of h.history) {
    if (session.user?.uid === "parent-uid") assert.equal(session.role, "parent");
  }
});

test("a driver account submitted as parent never exposes the driver UI", async () => {
  const profile = deferred();
  const h = harness(() => profile.promise);
  const login = h.render().login("parent@example.com", "password", "parent");
  assert.equal(h.render().role, null);
  profile.resolve({ role: "driver", driverId: "DRV-001" });
  await assert.rejects(login, /not registered as a parent/);
  assert.equal(h.signouts, 1);
  assert.equal(h.render().user, null);
  assert.equal(h.render().loading, false);
  assert.ok(h.history.every(session => session.role === null));
});

test("late profile reads cannot restore an old driver after the parent signs in", async () => {
  const oldProfile = deferred();
  const h = harness(uid => uid === "driver-uid" ? oldProfile.promise : { role: "parent" });
  const restoring = h.restore({ uid: "driver-uid" });
  await h.render().login("parent@example.com", "password", "parent");
  oldProfile.resolve({ role: "driver", driverId: "DRV-001" });
  await restoring;
  assert.equal(h.render().role, "parent");
  assert.equal(h.render().user.uid, "parent-uid");
});

test("logout invalidates a profile read already in progress", async () => {
  const profile = deferred();
  const h = harness(() => profile.promise);
  const restoring = h.restore({ uid: "driver-uid" });
  await h.render().logout();
  profile.resolve({ role: "driver", driverId: "DRV-001" });
  await restoring;
  assert.equal(h.render().user, null);
  assert.equal(h.render().role, null);
});

test("unmounting discards an outstanding profile read", async () => {
  const profile = deferred();
  const h = harness(() => profile.promise);
  const restoring = h.restore({ uid: "driver-uid" });
  h.cleanup();
  const updates = h.history.length;
  profile.resolve({ role: "driver", driverId: "DRV-001" });
  await restoring;
  assert.equal(h.history.length, updates);
});

test("missing, unsupported and unreadable restored roles finish loading without portal access", async () => {
  for (const profile of [null, {}, { role: "admin" }, { role: "teacher" }, { role: {} }, new Error("permission denied")]) {
    const h = harness(() => { if (profile instanceof Error) throw profile; return profile; });
    await h.restore({ uid: "account-uid" });
    assert.equal(h.render().user, null);
    assert.equal(h.render().role, null);
    assert.equal(h.render().loading, false);
  }
});

test("profile read failure during login signs out and cannot leave the app loading", async () => {
  const h = harness(() => { throw new Error("permission denied"); });
  await assert.rejects(h.render().login("parent@example.com", "password", "parent"), /permission denied/);
  assert.equal(h.signouts, 1);
  assert.equal(h.render().role, null);
  assert.equal(h.render().loading, false);
});

test("restored drivers retain their own role and driver mapping", async () => {
  const h = harness(() => ({ role: "driver", driverId: "DRV-001" }));
  await h.restore({ uid: "driver-uid" });
  assert.equal(h.render().role, "driver");
  assert.equal(h.render().driverId, "DRV-001");
});

test("navigator protects both portals for loading, signed-out and opposite-role sessions", () => {
  for (const [session, allowed] of [
    [{ user: null, role: null, loading: true }, []],
    [{ user: null, role: null, loading: false }, []],
    [{ user: { uid: "one" }, role: "parent", loading: true }, []],
    [{ user: { uid: "one" }, role: "parent", loading: false }, ["parent"]],
    [{ user: { uid: "two" }, role: "driver", loading: false }, ["driver"]],
    [{ user: { uid: "three" }, role: "teacher", loading: false }, []],
  ]) {
    const { default: RootLayout } = compile("../app/_layout.tsx", {
      "@/src/background-location": {},
      "expo-router": { Stack: Object.assign(() => null, { Screen: "screen", Protected: "protected" }) },
      "expo-status-bar": { StatusBar: "status" },
      "@/src/auth": { AuthProvider: "auth", useAuth: () => session },
      "@/src/app-guide": { AppGuideProvider: "guide" },
    });
    const roleStack = RootLayout().props.children.props.children[1];
    const screens = roleStack.type().props.children;
    assert.deepEqual(screens.slice(1).filter(screen => screen.props.guard).map(screen => screen.props.children.props.name), allowed);
  }
});
