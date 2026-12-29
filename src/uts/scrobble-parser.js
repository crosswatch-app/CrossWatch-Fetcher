/* src/uts/scrobble-parser.js */
/* CrossWatch Fetcher - Reads the player of a streaming service, after ScrobbleParser of Universal Trakt Scrobbler (MIT, (c) 2020 trakt-tools) */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {createScrobbleItem} from "./item.js";
import {ScriptInjector} from "./script-injector.js";
import {Shared} from "./shared.js";

const parsers = new Map();
const LONG_VIDEO_SECONDS = 60;

export const getScrobbleParser = id => parsers.get(id);

const lasting = player => Number.isFinite(player.duration) && player.duration > 0;
const first = async tries => {
  for (const attempt of tries) {
    try {
      const value = await attempt();
      if (value) return value;
    } catch {}
  }
  return null;
};

export class ScrobbleParser {
  item = null;
  step = "";
  videoPlayer = null;
  onClick = null;
  #time = 0;
  #progress = 0;
  #failing = null;

  constructor(api, options = {}) {
    this.api = api;
    this.options = {videoPlayerSelector:"video", watchingUrlRegex:null, ...options};
    parsers.set(api.id, this);
  }

  getLocation() { return location.href; }

  async parsePlayback() {
    const found = await first([() => this.parsePlaybackFromVideoPlayer(), () => this.parsePlaybackFromInjectedScript(), () => this.parsePlaybackFromDom(), () => this.parsePlaybackFromCustom()]);
    this.step = "no player";
    if (!found) return null;
    const {currentTime, duration} = found;
    const progress = found.progress ?? (currentTime !== undefined && duration ? currentTime / duration * 100 : undefined);
    this.step = "no progress";
    if (!(progress > 0)) return null;
    let paused = found.isPaused;
    if (paused === undefined && currentTime !== undefined) paused = this.#time === currentTime;
    else if (paused === undefined) paused = this.#progress === progress;
    this.#time = currentTime ?? this.#time;
    this.#progress = progress;
    this.item ||= await this.parseItem();
    this.step = this.item ? "" : this.#failing ? "title not found" : "no title id";
    return this.item ? {isPaused:paused, progress, currentTime, duration} : null;
  }

  parsePlaybackFromVideoPlayer() {
    const selector = this.options.videoPlayerSelector;
    if (!selector) return null;
    if (this.videoPlayer && (!document.body.contains(this.videoPlayer) || !this.videoPlayer.matches(selector))) {
      this.videoPlayer = null;
      return null;
    }
    this.videoPlayer = this.#pick(selector);
    const player = this.videoPlayer;
    return player ? {isPaused:player.paused, currentTime:player.currentTime, duration:player.duration} : null;
  }

  #pick(selector) {
    const players = [...document.querySelectorAll(selector)].filter(lasting);
    const best = paused => {
      const rows = players.filter(player => player.paused === paused);
      return rows.find(player => player.duration > LONG_VIDEO_SECONDS) || rows[0] || null;
    };
    if (this.videoPlayer && lasting(this.videoPlayer)) return this.videoPlayer.paused ? best(false) || this.videoPlayer : this.videoPlayer;
    return best(false) || best(true);
  }

  parsePlaybackFromInjectedScript() { return this.#injected("playback"); }
  parsePlaybackFromDom() { return null; }
  parsePlaybackFromCustom() { return null; }

  parseItem() {
    return first([() => this.parseItemFromApi(), () => this.parseItemFromInjectedScript(), () => this.parseItemFromDom(), () => this.parseItemFromCustom()]);
  }

  async parseItemFromApi() {
    const id = await this.parseItemId();
    if (!id || id === this.#failing) return null;
    this.#failing = id;
    const item = await this.api.getItem(id);
    if (item) this.#failing = null;
    return item;
  }

  async parseItemFromInjectedScript() {
    const values = await this.#injected("item");
    return values ? createScrobbleItem(values) : null;
  }

  parseItemFromDom() { return null; }
  parseItemFromCustom() { return null; }

  parseItemId() {
    return first([() => this.parseItemIdFromUrl(), () => this.parseItemIdFromInjectedScript(), () => this.parseItemIdFromDom(), () => this.parseItemIdFromCustom()]);
  }

  parseItemIdFromUrl() {
    const {id, episodeId, movieId} = this.options.watchingUrlRegex?.exec(this.getLocation())?.groups ?? {};
    return episodeId || movieId || id || null;
  }

  parseItemIdFromInjectedScript() { return this.#injected("item-id"); }
  parseItemIdFromDom() { return null; }
  parseItemIdFromCustom() { return null; }

  #injected(key) {
    return `${this.api.id}-${key}` in Shared.functionsToInject ? ScriptInjector.inject(this.api.id, key) : null;
  }

  getItem() { return this.item; }

  clearItem() {
    this.item = null;
    this.#time = 0;
    this.#progress = 0;
  }
}
