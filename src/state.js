/* src/state.js */
/* CrossWatch Fetcher - What is playing and how far the reading is */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {api, t} from "./browser.js";
import {SERVICES} from "./services.js";

const language = api.i18n.getUILanguage();
const PROBLEMS = {login:"problemLogin", profile:"problemProfile", refused:"problemRefused", changed:"problemChanged", failed:"problemFailed"};
const PLAYING_FOR = 150_000;
const PAUSED_FOR = 900_000;

export const count = value => new Intl.NumberFormat(language).format(value);
export const clock = moment => new Intl.DateTimeFormat(language, {hour:"2-digit", minute:"2-digit", ...(new Date(moment).toDateString() === new Date().toDateString() ? {} : {weekday:"short"})}).format(moment);
export const number = card => card.season != null && card.episode != null ? `S${card.season} E${card.episode}` : "";
export const shareOf = ({done, total}) => total ? done / total : null;
export const readingText = ({step, done, total}) => total ? t(step === "details" ? "readingDetails" : "readingHistory", count(done), count(total)) : done ? t("readingCount", count(done)) : t("reading");
export const problemText = (id, status) => t(PROBLEMS[status.problem] || "problemFailed", status.problem === "refused" ? clock(status.retry_at) : SERVICES[id].label);

export function playingNow(live, shown, now = Date.now()) {
  const open = Object.values(live.open || {}).filter(row => now - row.at < (row.state === "playing" ? PLAYING_FOR : PAUSED_FOR))
    .sort((left, right) => (right.state === "playing") - (left.state === "playing") || right.at - left.at)[0];
  if (!open || !SERVICES[open.service]) return null;
  const item = open.item, card = (shown?.playing || []).find(row => row.service === open.service && row.id === item.id), known = card?.art ? card : null;
  const position = open.position == null ? null : open.position + (open.state === "playing" ? (now - open.at) / 1000 : 0);
  const share = open.duration && position !== null ? position / open.duration : open.progress == null ? null : open.progress / 100;
  return {service:open.service, title:known?.title || item.show_title || item.title || "", season:known ? known.season : item.season ?? null, episode:known ? known.episode : item.number ?? null,
    episode_title:item.kind === "episode" ? known?.episode_title || item.title || "" : "", art:known?.art || "", paused:open.state !== "playing",
    share:share === null ? null : Math.min(1, Math.max(0, share)), left:open.duration && position !== null ? Math.max(0, Math.round((open.duration - position) / 60)) : null};
}
