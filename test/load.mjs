// Test loader: evaluates the card source (a plain script, as shipped in dist/) in an isolated context
// with minimal browser stubs, and returns the requested top-level bindings. The bundle is unchanged.
import vm from "node:vm";
import { source } from "./source.mjs";

// The card's intervals do nothing by default (they would keep the test process alive); a test may route them to
// node:test's mock timers.
export const timers = { setInterval: () => 0, clearInterval() {} };

// Tests must not depend on the real clock: pass the mock's NOW to every time-taking helper (devicesOf, onAdvertisements…)
// and override a card's `_now` (`el._now = () => NOW`). `clock` replaces the context's Date (a shifted Date in the
// guard test of bluetooth-card.test.mjs, which fails if a render reads the real clock).
export const load = (names, { clock = Date } = {}) => {
  const src = source;
  class HTMLElement {
    attachShadow() {
      // Listeners kept by type, so tests can dispatch events to them.
      this.shadowRoot = {
        listeners: {},
        addEventListener(type, fn) {
          (this.listeners[type] ??= []).push(fn);
        },
        querySelector: () => null,
        innerHTML: "",
      };
      return this.shadowRoot;
    }
    dispatchEvent(ev) {
      (this.events ??= []).push(ev);
    }
    appendChild() {}
  }
  const registry = new Map();
  const docListeners = {};
  const context = {
    HTMLElement,
    customElements: { get: (n) => registry.get(n), define: (n, c) => registry.set(n, c) },
    window: {
      addEventListener(type, fn) {
        this[`on_${type}`] = fn;
      },
      removeEventListener(type, fn) {
        if (this[`on_${type}`] === fn) delete this[`on_${type}`];
      },
      dispatchEvent(ev) {
        (this.events ??= []).push(ev);
      },
    },
    // The document's capture listeners by type, so tests can tap outside a card.
    document: {
      listeners: docListeners,
      addEventListener(type, fn) {
        (docListeners[type] ??= new Set()).add(fn);
      },
      removeEventListener(type, fn) {
        docListeners[type]?.delete(fn);
      },
      createElement: (tag) => ({ tag, addEventListener() {}, appendChild() {} }),
    },
    console: { info() {}, error() {}, log() {}, warn() {} },
    CustomEvent: class {
      constructor(type, init) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
    CSS: { escape: (s) => String(s) },
    history: {
      pushState(_s, _t, path) {
        this.last = path;
      },
    },
    setInterval: (...a) => timers.setInterval(...a),
    clearInterval: (t) => timers.clearInterval(t),
    setTimeout,
    clearTimeout,
    Intl,
    Date: clock,
  };
  vm.createContext(context);
  return vm.runInContext(`${src}\n;({ ${names.join(", ")} })`, context);
};
