'use strict';

/**
 * A media used by a component: a URL or an attachment.
 */
class UnfurledMediaItem {
  /**
   * @property {string} [url] Supports arbitrary urls and `attachment://<filename>` references
   */
  /**
   * @param {UnfurledMediaItem | APIUnfurledMediaItem} [data={}] The data
   */
  constructor(data = {}) {
    /**
     * URL of the media, or an `attachment://<filename>` reference
     * @type {?string}
     */
    this.url = data.url ?? null;
    /**
     * Raw data of the media
     * @type {APIUnfurledMediaItem}
     */
    this.data = data;
  }
  /**
   * Returns the API-compatible JSON for this media item
   * @returns {APIUnfurledMediaItem}
   */
  toJSON() {
    return { ...this.data };
  }
}

module.exports = UnfurledMediaItem;
