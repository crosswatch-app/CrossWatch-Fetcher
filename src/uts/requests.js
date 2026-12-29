/* src/uts/requests.js */
/* CrossWatch Fetcher - Requests of the vendored service files */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {getHost} from "./host.js";
import {RequestError} from "./request-error.js";

const make = shared => ({
  withHeaders:shared,
  async send(request) {
    if (!/^https:\/\//.test(request.url || "")) throw new RequestError({request:{url:request.url}, status:-1, text:"Invalid request URL"});
    const text = typeof request.body === "string";
    const headers = {...shared, "Content-Type":text ? "application/x-www-form-urlencoded" : "application/json", ...request.headers};
    const body = request.body === undefined ? undefined : text ? request.body : JSON.stringify(request.body);
    const answer = await getHost().request({url:request.url, method:request.method, headers, body});
    if (answer.status < 200 || answer.status >= 400) {
      throw new RequestError({request:{url:request.url, method:request.method}, status:answer.status, text:answer.text, isCanceled:answer.canceled});
    }
    return answer.text;
  },
});

export const Requests = make({});
export const withHeaders = (headers, instance = Requests) => make({...instance.withHeaders, ...headers});
