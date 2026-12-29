/* src/uts/service-api.js */
/* CrossWatch Fetcher - Base of the vendored service APIs */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const apis = new Map();

export const getServiceApi = id => apis.get(id);

export class ServiceApi {
  constructor(id) {
    this.id = id;
    this.reset();
    apis.set(id, this);
  }
  reset() {
    this.hasReachedHistoryEnd = false;
    this.nextHistoryPage = 0;
    this.nextHistoryUrl = "";
  }
  async checkLogin() { return !!this.session && this.session.profileName !== null; }
  async loadHistoryItems() { return []; }
  isNewHistoryItem() { return true; }
  getHistoryItemId() { return ""; }
  prepareHistoryItems(items) { return items; }
  convertHistoryItems() { return []; }
  updateItemFromHistory() {}
  async getItem() { return null; }
}
