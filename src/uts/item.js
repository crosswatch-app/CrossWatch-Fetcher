/* src/uts/item.js */
/* CrossWatch Fetcher - Titles read by the vendored service files */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const plain = value => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const correctItemTitle = title => title;

class Item {
  constructor(values) {
    this.serviceId = values.serviceId;
    this.title = values.title ?? "";
    this.year = values.year || 0;
    this.watchedAt = values.watchedAt;
    this.progress = values.progress ? Math.round(values.progress * 100) / 100 : 0;
    this.id = values.id ? String(values.id) : "";
  }
  save() { return {serviceId:this.serviceId, id:this.id, title:this.title, year:this.year, watchedAt:this.watchedAt, progress:this.progress, type:this.type}; }
  clone() { return new this.constructor(this); }
}

export class ShowItem extends Item {
  type = "show";
  constructor(values) {
    super(values);
    this.id ||= plain(this.title);
  }
}

export class MovieItem extends Item {
  type = "movie";
  constructor(values) {
    super(values);
    this.id ||= plain(this.title);
  }
}

export class EpisodeItem extends Item {
  type = "episode";
  constructor(values) {
    super(values);
    this.season = values.season;
    this.number = values.number;
    this.show = new ShowItem(values.show);
    this.id ||= `${plain(this.show.title)}-s${this.season ?? 0}-e${this.number ?? 0}-${plain(this.title)}`;
  }
  save() { return {...super.save(), season:this.season, number:this.number, show:this.show.save()}; }
}

export const createScrobbleItem = values => values.type === "episode" ? new EpisodeItem(values) : new MovieItem(values);
