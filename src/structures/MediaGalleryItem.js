'use strict';

const UnfurledMediaItem = require('./UnfurledMediaItem');

/**
 * An image or a video of a {@link MediaGalleryComponent}.
 */
class MediaGalleryItem {
  /**
   * @property {UnfurledMediaItem} [media] A url or attachment
   * @property {string} [description] Alt text for the media, max 1024 characters
   * @property {boolean} [spoiler] Whether the media should be a spoiler (or blurred out). Defaults to false
   */

  /**
   * @param {MediaGalleryItem | APIMediaGalleryItem} [data={}] The data
   */
  constructor(data = {}) {
    /**
     * A url or attachment
     * @type {UnfurledMediaItem}
     */
    this.media = new UnfurledMediaItem(data.media);

    /**
     * Alt text for the media, max 1024 characters
     * @type {string}
     */
    this.description = data.description ?? null;

    /**
     * Whether the media should be a spoiler (or blurred out). Defaults to false
     * @type {boolean}
     */
    this.spoiler = data.spoiler ?? false;
  }

  /**
   * Returns the API-compatible JSON for this component
   * @returns {APIMediaGalleryItem}
   */
  toJSON() {
    return {
      media: this.media.toJSON(),
      description: this.description,
      spoiler: this.spoiler,
    };
  }
}

module.exports = MediaGalleryItem;
