/**
 * The reactive runtime, inlined into every compiled page as plain JS (about 55 lines, no libraries).
 *
 * - `createState` wraps the state in Proxies and records which top-level keys changed.
 * - The first change schedules one microtask, so many changes in a handler cost one flush.
 * - `flush(keys)` re-runs only the bindings whose `deps` include a changed key (`null` runs all).
 * - `on` listens at the document, so elements created later (`for each`) still get their handlers.
 */
export const RUNTIME = `function createState(initial, flush) {
  const dirty = new Set();
  const proxies = new WeakMap();
  const mark = (key) => {
    if (dirty.size === 0) {
      queueMicrotask(() => {
        const keys = [...dirty];
        dirty.clear();
        flush(keys);
      });
    }
    dirty.add(key);
  };
  const wrap = (target, root) => {
    let proxy = proxies.get(target);
    if (!proxy) {
      proxy = new Proxy(target, {
        get(obj, key) {
          const value = obj[key];
          return value !== null && typeof value === "object" ? wrap(value, root ?? key) : value;
        },
        set(obj, key, value) {
          obj[key] = value;
          mark(root ?? key);
          return true;
        },
      });
      proxies.set(target, proxy);
    }
    return proxy;
  };
  return wrap(initial, null);
}
function flush(keys) {
  for (const b of bindings) {
    if (keys === null || b.deps.some((dep) => keys.includes(dep))) {
      const el = document.querySelector(b.sel);
      if (el) b.run(el);
    }
  }
}
function attr(el, name, value) {
  if (/^(href|src)$/i.test(name) && !/^(https?:\\/\\/|[./#])/.test(value)) el.removeAttribute(name);
  else el.setAttribute(name, value);
}
function on(sel, type, handler) {
  document.addEventListener(type, (event) => {
    const el = event.target.closest(sel);
    if (el) handler(event, el);
  });
}`
