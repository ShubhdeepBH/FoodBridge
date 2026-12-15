const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const REACT_NODE_MODULES = path.join(REPO_ROOT, "react-about", "node_modules");
const reactRequire = createRequire(path.join(REPO_ROOT, "react-about", "package.json"));

const esbuild = reactRequire("esbuild");
const React = reactRequire("react");
const jsxRuntime = reactRequire("react/jsx-runtime");

function createStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    }
  };
}

function makeSignedJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.signature`;
}

/**
 * Compiles an ES module / JSX file inside react-about/src in-memory and evaluates it with mocked globals.
 */
function loadReactModule(relPathFromRoot, envOverrides = {}) {
  const fullPath = path.join(REPO_ROOT, relPathFromRoot);
  const result = esbuild.buildSync({
    entryPoints: [fullPath],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    jsx: "automatic",
    external: ["react", "react-dom", "react-dom/server", "react/jsx-runtime"],
    loader: { ".css": "empty" }
  });

  const code = result.outputFiles[0].text;
  const sessionStorage = envOverrides.sessionStorage || createStorageMock();
  const localStorage = envOverrides.localStorage || createStorageMock();
  const redirects = [];
  const navigations = [];

  const location = envOverrides.location || {
    href: "http://localhost:5500/",
    pathname: "/",
    port: "5500",
    hash: "",
    search: "",
    replace(url) {
      redirects.push(url);
      this.href = url;
    }
  };

  if (typeof location.replace !== "function") {
    location.replace = function (url) {
      redirects.push(url);
      this.href = url;
    };
  }

  let hrefBacking = location.href || "";
  Object.defineProperty(location, "href", {
    configurable: true,
    get() {
      return hrefBacking;
    },
    set(val) {
      hrefBacking = String(val);
      navigations.push(hrefBacking);
    }
  });

  const windowObj = envOverrides.window || {
    location,
    addEventListener() {},
    removeEventListener() {}
  };
  if (!windowObj.location) windowObj.location = location;

  const documentObj = envOverrides.document || {
    getElementById(id) {
      if (id === "root" && envOverrides.rootDataPage) {
        return {
          getAttribute(attr) {
            return attr === "data-page" ? envOverrides.rootDataPage : null;
          }
        };
      }
      return null;
    }
  };

  const sandbox = {
    module: { exports: {} },
    exports: {},
    require(id) {
      if (id === "react") return React;
      if (id === "react/jsx-runtime") return jsxRuntime;
      return reactRequire(id);
    },
    window: windowObj,
    document: documentObj,
    location,
    sessionStorage,
    localStorage,
    fetch: envOverrides.fetch || (async () => ({ ok: true, status: 200, json: async () => [] })),
    console: envOverrides.console || { log() {}, warn() {}, error() {} },
    atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
    Buffer,
    URL,
    URLSearchParams,
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    JSON,
    Math,
    Set,
    Map,
    Promise,
    RegExp,
    Error,
    setTimeout,
    clearTimeout,
    encodeURIComponent,
    decodeURIComponent
  };
  sandbox.global = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.exports = sandbox.module.exports;

  const fn = new vm.Script(code, { filename: fullPath });
  const context = vm.createContext(sandbox);
  fn.runInContext(context);

  return {
    exports: sandbox.module.exports,
    sandbox,
    sessionStorage,
    localStorage,
    redirects,
    navigations
  };
}

function depsEqual(prev, next) {
  if (!prev || !next || prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    if (!Object.is(prev[i], next[i])) return false;
  }
  return true;
}

/**
 * Lightweight stateful React 18 functional component renderer supporting hooks, context, events, and async effects.
 */
function renderReactApp(elementFactory) {
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
  const instances = new Map();
  let pendingEffects = [];
  let rootTree = null;

  function renderNode(node, pathKey, contextMap) {
    if (node === null || node === undefined || typeof node === "boolean") {
      return null;
    }
    if (typeof node === "string" || typeof node === "number") {
      return String(node);
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => renderNode(child, `${pathKey}[${idx}]`, contextMap)).filter((n) => n !== null);
    }
    if (typeof node !== "object") {
      return null;
    }

    const { type, props = {} } = node;
    if (type === React.Fragment) {
      return renderNode(props.children, `${pathKey}.frag`, contextMap);
    }

    if (type && typeof type === "object" && type.$$typeof === Symbol.for("react.provider")) {
      const nextCtx = new Map(contextMap);
      nextCtx.set(type._context, props.value);
      return renderNode(props.children, `${pathKey}.prov`, nextCtx);
    }

    if (typeof type === "function") {
      const key = node.key !== null && node.key !== undefined ? `${pathKey}:${type.name || "Fn"}#${node.key}` : `${pathKey}:${type.name || "Fn"}`;
      let inst = instances.get(key);
      if (!inst) {
        inst = { hooks: [], cleanups: new Map() };
        instances.set(key, inst);
      }

      let hookIdx = 0;
      const prevDispatcher = internals.ReactCurrentDispatcher.current;

      const scheduleEffect = (deps, createFn) => {
        const idx = hookIdx++;
        const prev = inst.hooks[idx];
        const changed = !prev || deps === undefined || !depsEqual(prev.deps, deps);
        inst.hooks[idx] = { deps };
        if (changed) {
          pendingEffects.push(() => {
            const oldCleanup = inst.cleanups.get(idx);
            if (typeof oldCleanup === "function") oldCleanup();
            const cleanup = createFn();
            if (typeof cleanup === "function") inst.cleanups.set(idx, cleanup);
          });
        }
      };

      internals.ReactCurrentDispatcher.current = {
        useState(initialState) {
          const idx = hookIdx++;
          if (idx >= inst.hooks.length) {
            const val = typeof initialState === "function" ? initialState() : initialState;
            const slot = { value: val };
            slot.setState = (updater) => {
              slot.value = typeof updater === "function" ? updater(slot.value) : updater;
            };
            inst.hooks[idx] = slot;
          }
          const slot = inst.hooks[idx];
          return [slot.value, slot.setState];
        },
        useReducer(reducer, initialArg, init) {
          const idx = hookIdx++;
          if (idx >= inst.hooks.length) {
            const val = init ? init(initialArg) : initialArg;
            const slot = { value: val };
            slot.dispatch = (action) => {
              slot.value = reducer(slot.value, action);
            };
            inst.hooks[idx] = slot;
          }
          const slot = inst.hooks[idx];
          return [slot.value, slot.dispatch];
        },
        useRef(initialVal) {
          const idx = hookIdx++;
          if (idx >= inst.hooks.length) {
            inst.hooks[idx] = { current: initialVal };
          }
          return inst.hooks[idx];
        },
        useMemo(factory, deps) {
          const idx = hookIdx++;
          const prev = inst.hooks[idx];
          if (!prev || deps === undefined || !depsEqual(prev.deps, deps)) {
            inst.hooks[idx] = { value: factory(), deps };
          }
          return inst.hooks[idx].value;
        },
        useCallback(fn, deps) {
          const idx = hookIdx++;
          const prev = inst.hooks[idx];
          if (!prev || deps === undefined || !depsEqual(prev.deps, deps)) {
            inst.hooks[idx] = { value: fn, deps };
          }
          return inst.hooks[idx].value;
        },
        useEffect(create, deps) {
          scheduleEffect(deps, create);
        },
        useLayoutEffect(create, deps) {
          scheduleEffect(deps, create);
        },
        useContext(ctx) {
          return contextMap.has(ctx) ? contextMap.get(ctx) : ctx._currentValue;
        }
      };

      let rendered;
      try {
        rendered = type(props);
      } finally {
        internals.ReactCurrentDispatcher.current = prevDispatcher;
      }
      return renderNode(rendered, key, contextMap);
    }

    if (typeof type === "string") {
      const { children, ...restProps } = props;
      return {
        type,
        props: restProps,
        children: renderNode(children, `${pathKey}.${type}`, contextMap)
      };
    }

    return null;
  }

  function render() {
    for (let pass = 0; pass < 5; pass += 1) {
      pendingEffects = [];
      rootTree = renderNode(elementFactory(), "root", new Map());
      if (pendingEffects.length === 0) break;
      const toRun = [...pendingEffects];
      pendingEffects = [];
      toRun.forEach((fn) => fn());
    }
    return rootTree;
  }

  async function flushAsync(rounds = 6) {
    render();
    for (let i = 0; i < rounds; i += 1) {
      await new Promise((r) => setTimeout(r, 4));
      render();
    }
  }

  function collectNodes(predicate, node = rootTree, acc = []) {
    if (node === null || node === undefined || typeof node === "string") return acc;
    if (Array.isArray(node)) {
      node.forEach((child) => collectNodes(predicate, child, acc));
      return acc;
    }
    if (predicate(node)) acc.push(node);
    if (node.children !== undefined) collectNodes(predicate, node.children, acc);
    return acc;
  }

  function getText(node = rootTree) {
    if (node === null || node === undefined) return "";
    if (typeof node === "string") return node;
    if (Array.isArray(node)) return node.map((c) => getText(c)).join(" ");
    return getText(node.children);
  }

  function getById(id) {
    const matches = collectNodes((n) => n.props && n.props.id === id);
    return matches[0] || null;
  }

  function findAll(predicate) {
    return collectNodes(predicate);
  }

  async function clickNode(node, extraEvent = {}) {
    if (!node || !node.props || typeof node.props.onClick !== "function") {
      throw new Error("Node does not have onClick handler");
    }
    await node.props.onClick({ preventDefault() {}, stopPropagation() {}, target: node.props, ...extraEvent });
    await flushAsync();
  }

  async function changeInput(node, value) {
    if (!node || !node.props || typeof node.props.onChange !== "function") {
      throw new Error("Node does not have onChange handler");
    }
    node.props.onChange({ target: { value } });
    render();
    await flushAsync(2);
  }

  async function submitForm(formNode) {
    if (!formNode || !formNode.props || typeof formNode.props.onSubmit !== "function") {
      throw new Error("Form node does not have onSubmit handler");
    }
    await formNode.props.onSubmit({ preventDefault() {}, stopPropagation() {} });
    await flushAsync();
  }

  render();

  return {
    render,
    flushAsync,
    getTree: () => rootTree,
    getText,
    getById,
    findAll,
    clickNode,
    changeInput,
    submitForm
  };
}

module.exports = {
  REPO_ROOT,
  REACT_NODE_MODULES,
  React,
  createStorageMock,
  makeSignedJwt,
  loadReactModule,
  renderReactApp
};
