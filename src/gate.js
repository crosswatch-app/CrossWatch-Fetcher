/* src/gate.js */
/* CrossWatch Fetcher - Pace and refusals of the requests to a streaming service */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
export const PACE = 3000;
const TIMEOUT = 30_000;

export class Problem extends Error {
  constructor(kind, cause) {
    super(kind, {cause});
    this.kind = kind;
  }
}

export const problemOf = status => status === 401 ? "login" : [403, 429, 451, 503].includes(status) ? "refused" : status >= 500 || status <= 0 ? "failed" : "";

export function createGate({pace = PACE, wait = ms => new Promise(done => setTimeout(done, ms)), now = Date.now, before = async () => {}, get = fetch} = {}) {
  let last = -Infinity, chain = Promise.resolve(), problem = null, login = null;
  const once = async ({url, method = "GET", headers = {}, body}) => {
    if (problem) return {status:0, text:"", canceled:true};
    const rest = last + pace - now();
    if (rest > 0) await wait(rest);
    try { await before(); }
    catch (error) {
      problem = error;
      return {status:0, text:"", canceled:true};
    }
    last = now();
    let status = 0, text = "", address = url;
    try {
      const answer = await get(url, {method, headers, body, credentials:"include", signal:AbortSignal.timeout(TIMEOUT)});
      status = answer.status;
      address = answer.url || url;
      text = await answer.text();
    } catch { status = 0; }
    const kind = problemOf(status);
    if (kind === "login") login = new Problem(kind);
    else if (kind) problem = new Problem(kind);
    else if (status < 300) login = null;
    return {status, text, url:address};
  };
  return {
    request(details) {
      const next = chain.then(() => once(details));
      chain = next.catch(() => {});
      return next;
    },
    check() {
      if (problem || login) throw problem || login;
    },
  };
}
