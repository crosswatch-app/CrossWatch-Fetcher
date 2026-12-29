/* src/browser.js */
/* CrossWatch Fetcher - Browser API and stored values */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
export const api = globalThis.browser ?? globalThis.chrome;
export {VERSION} from "./version.js";
export const t = (key, ...values) => api.i18n.getMessage(key, values.map(String)) || key;

export async function load(key, fallback = null, area = "local") {
  return (await api.storage[area].get(key))[key] ?? fallback;
}

export const save = (key, value, area = "local") => value === null ? api.storage[area].remove(key) : api.storage[area].set({[key]:value});

const queues = new Map();

export function change(key, work, fallback = {}, area = "local") {
  const next = (queues.get(key) || Promise.resolve()).then(async () => {
    const value = await load(key, structuredClone(fallback), area);
    const result = await work(value);
    await save(key, result === undefined ? value : result, area);
    return result === undefined ? value : result;
  });
  queues.set(key, next.catch(() => {}));
  return next;
}

export const allowed = origins => api.permissions.contains({origins});
