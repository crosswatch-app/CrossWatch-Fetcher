/* src/crosswatch.js */
/* CrossWatch Fetcher - Calls to the user's own CrossWatch */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {VERSION} from "./version.js";

const FORMAT = "1";
const TIMEOUT = 45_000;

export class CrossWatchError extends Error {
  constructor(code, status = 0) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function cleanAddress(value) {
  const text = String(value || "").trim();
  if (!text || /^(?!https?:)[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) return "";
  const local = /^(localhost|\[|\d{1,3}(\.\d{1,3}){3}|[^./:]+(:|\/|$)|[^/:]+\.(local|lan|home|internal)(:|\/|$))/i;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `${local.test(text) ? "http" : "https"}://${text}`);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
    return `${url.origin}${url.pathname.replace(/\/(login|index\.html)?\/?$/, "")}`;
  } catch { return ""; }
}

export const originOf = server => {
  const url = new URL(server);
  return `${url.protocol}//${url.hostname}/*`;
};

const addressOf = (server, path) => `${server}/webhook/fetcher/v1/${path}`;
const headersOf = token => ({"x-crosswatch-fetcher":VERSION, "x-crosswatch-format":FORMAT, ...(token ? {"x-crosswatch-token":token} : {})});

export async function artwork({url, token}, path, view) {
  const answer = await fetch(addressOf(url, `art/${path}${path.includes("?") ? "&" : "?"}view=${view}`), {credentials:"include", signal:AbortSignal.timeout(TIMEOUT), headers:headersOf(token)});
  if (!answer.ok || !/^image\//.test(answer.headers.get("content-type") || "")) throw new CrossWatchError("no_artwork", answer.status);
  return answer.blob();
}

export async function callCrossWatch(server, path, {token = "", body = null} = {}) {
  let answer;
  try {
    answer = await fetch(addressOf(server, path), {
      method:body ? "POST" : "GET", credentials:"include", cache:"no-store", signal:AbortSignal.timeout(TIMEOUT),
      headers:{"content-type":"application/json", ...headersOf(token)},
      ...(body ? {body:JSON.stringify(body)} : {}),
    });
  } catch { throw new CrossWatchError("unreachable"); }
  const data = await answer.json().catch(() => null);
  if (!data || typeof data.ok !== "boolean") throw new CrossWatchError("not_crosswatch", answer.status);
  if (!data.ok) throw new CrossWatchError(data.error?.code || "unreachable", answer.status);
  return data;
}

export const olderThan = (version, minimum) => {
  const left = String(version).split(".").map(Number), right = String(minimum || "0").split(".").map(Number);
  for (let index = 0; index < 3; index++) if ((left[index] || 0) !== (right[index] || 0)) return (left[index] || 0) < (right[index] || 0);
  return false;
};
