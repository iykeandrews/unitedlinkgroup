const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm"),
  ts = require("typescript");
function load(file, mocks) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    }).outputText,
    {
      exports,
      require: (n) => {
        if (!(n in mocks)) throw Error("Unexpected import " + n);
        return mocks[n];
      },
      console,
      URL,
      process: { env: {} },
      __DEV__: false,
      Set,
      Promise,
    },
  );
  return exports;
}
async function main() {
  let token = "old",
    stored = {
      token: "old",
      refresh: "refresh",
      user: { businessId: "b" },
      businessId: "b",
    },
    removed = 0,
    posts = 0,
    failed = false;
  let request, response;
  const api = {
    defaults: { headers: {}, baseURL: "https://example.com/api" },
    interceptors: {
      request: { use: (f) => (request = f) },
      response: { use: (_, f) => (response = f) },
    },
    request: async (c) => ({ data: { ok: true }, config: c }),
  };
  const storage = { getItem: async (k) => (k === "businessId" ? "b" : null) };
  const session = {
    getAccessToken: async () => token,
    activateSession: (t) => (token = t),
    savedSession: async () => stored,
    saveSession: async (d) => {
      token = d.access_token;
      stored = { ...stored, token, refresh: d.refresh_token };
    },
    removeSession: async () => {
      removed++;
      token = null;
    },
  };
  const axios = {
    create: () => api,
    post: async () => {
      posts++;
      await new Promise((r) => setImmediate(r));
      if (failed) throw Error("Offline");
      return {
        data: {
          access_token: "renewed",
          refresh_token: "rotated",
          user: { businessId: "b" },
        },
      };
    },
  };
  const module = load("apps/mobile/src/services/api.ts", {
    axios: axios,
    "./sessionStore": session,
    "@react-native-async-storage/async-storage": storage,
    "react-native": { Platform: { OS: "ios" } },
    "expo-constants": {},
  });
  let expired = 0;
  module.onSessionExpired(() => expired++);
  const configs = await Promise.all([
    request({ url: "/auth/profile", headers: {} }),
    request({ url: "/employees/me", headers: {} }),
  ]);
  await Promise.all(
    configs.map((config) => response({ response: { status: 401 }, config })),
  );
  assert.equal(posts, 1);
  assert.equal(removed, 0);
  failed = true;
  const c = await request({ url: "/employees/me", headers: {} });
  await assert.rejects(
    () => response({ response: { status: 401 }, config: c }),
    /Offline/,
  );
  assert.equal(removed, 0);
  assert.equal(expired, 0);
  const login = await request({ url: "/auth/mobile-login", headers: {} });
  await assert.rejects(() =>
    response({ response: { status: 401 }, config: login }),
  );
  assert.equal(posts, 2);
  const stale = await request({ url: "/employees/me", headers: {} });
  module.clearApiSession();
  token = "new-login";
  await assert.rejects(() =>
    response({ response: { status: 401 }, config: stale }),
  );
  assert.equal(token, "new-login");
  assert.equal(removed, 0);
  const external = await request({
    url: "https://other.example/file",
    headers: { Authorization: "Bearer secret", "x-business-id": "b" },
  });
  assert.equal(external.headers.Authorization, undefined);
  const release = await request({
    url: "/mobile-release",
    headers: { Authorization: "Bearer secret", "x-business-id": "b" },
  });
  assert.deepEqual(release.headers, {});
  await assert.rejects(() =>
    response({ response: { status: 401 }, config: release }),
  );
  assert.equal(posts, 2);
  assert.equal(removed, 0);
  // Mount auth with a saved credential: it should validate the existing access
  // token, without rotating it or clearing the account on background transitions.
  let value,
    userState,
    effects = [],
    appStateListeners = [],
    refreshes = 0,
    slot = 0;
  const React = {
    createContext: () => ({ Provider: "provider" }),
    createElement: (type, props) => {
      if (type === "provider") value = props.value;
      return {};
    },
    useCallback: (f) => f,
    useContext: () => value,
    useEffect: (f) => effects.push(f),
    useRef: (v) => ({ current: v }),
    useState: (v) => {
      const i = slot++;
      return [
        i === 5 ? true : v,
        (n) => {
          if (i === 0) userState = n;
        },
      ];
    },
  };
  token = "saved";
  stored = { ...stored, token: "saved" };
  let employeeProfileUnavailable = false;
  const authApi = {
    defaults: { headers: {} },
    get: async (route) => {
      if (route === "/employees/me" && employeeProfileUnavailable)
        throw Error("Employee details unavailable");
      return {
        data:
          route === "/auth/profile"
            ? { employeeId: "e", businessId: "b", firstName: "TEST" }
            : { firstName: "TEST", lastName: "OFFICER" },
      };
    },
    post: async () => ({
      data: {
        access_token: "signed-in",
        refresh_token: "r",
        user: { businessId: "b" },
      },
    }),
  };
  const auth = load("apps/mobile/src/context/AuthContext.tsx", {
    react: React,
    "@react-native-async-storage/async-storage": {
      ...storage,
      multiSet: async () => {},
      setItem: async () => {},
    },
    "expo-local-authentication": {
      hasHardwareAsync: async () => true,
      isEnrolledAsync: async () => true,
      authenticateAsync: async () => ({ success: true }),
    },
    "../services/api": {
      __esModule: true,
      default: authApi,
      clearApiSession: () => (token = null),
      onSessionExpired: () => () => {},
      refreshSession: async () => {
        refreshes++;
        return "refreshed";
      },
    },
    "../services/sessionStore": session,
    "../services/push": { registerExpoPush: async () => {} },
    "../services/chatUrls": { chatFileUrl: () => "" },
  });
  auth.AuthProvider({ children: null });
  effects.forEach((f) => f());
  await new Promise((r) => setImmediate(r));
  assert.equal(userState?.firstName, "TEST");
  assert.equal(refreshes, 0);
  await value.signIn("test@example.com", "saved-password");
  assert.equal(userState?.lastName, "OFFICER");
  assert.equal(refreshes, 0);
  assert.equal(appStateListeners.length, 0);
  employeeProfileUnavailable = true;
  await value.signIn("test@example.com", "saved-password");
  assert.equal(userState?.firstName, "TEST");
  assert.equal(userState?.businessId, "b");
  await value.setBiometricPreference(true);
  await value.biometricSignIn();
  assert.equal(userState?.businessId, "b");
  console.log(
    "Session restore, saved-password sign-in, profile refresh, concurrent renewal, offline and stale-response checks passed",
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
