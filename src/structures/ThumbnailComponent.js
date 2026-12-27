'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const UnfurledMediaItem = require('./UnfurledMediaItem');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Displays a small image, as the accessory of a {@link SectionComponent}.
 * @extends {BaseMessageComponent}
 */
class ThumbnailComponent extends BaseMessageComponent {
  /**
   * @property {UnfurledMediaItem} [media] A url or attachment
   * @property {string} [description] Alt text for the media, max 1024 characters
   * @property {boolean} [spoiler] Whether the thumbnail should be a spoiler (or blurred out). Defaults to false
   */

  /**
   * @param {ThumbnailComponent | APIThumbnailComponent} [data={}] The data
   */
  constructor(data = {}) {
    super({ type: 'THUMBNAIL' });

    this.setup(data);
  }

  setup(data) {
    super.setup(data);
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
     * Whether the thumbnail should be a spoiler (or blurred out). Defaults to false
     * @type {boolean}
     */
    this.spoiler = data.spoiler ?? false;
  }

  /**
   * Returns the API-compatible JSON for this component
   * @returns {APIThumbnailComponent}
   */
  toJSON() {
    return {
      type: MessageComponentTypes[this.type],
      media: this.media.toJSON(),
      description: this.description,
      spoiler: this.spoiler,
    };
  }
}

module.exports = ThumbnailComponent;
