'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const UnfurledMediaItem = require('./UnfurledMediaItem');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Displays a file attached to the message.
 * @extends {BaseMessageComponent}
 */
class FileComponent extends BaseMessageComponent {
  /**
   * @property {UnfurledMediaItem} [file] This unfurled media item is unique in that it only supports attachment references using the attachment://<filename> syntax
   * @property {boolean} [spoiler] Whether the container should be a spoiler (or blurred out). Defaults to false.
   */

  /**
   * @param {FileComponent | APIFileComponent} [data={}] The data
   */
  constructor(data = {}) {
    super({ type: 'FILE' });

    this.setup(data);
  }

  setup(data) {
    super.setup(data);
    /**
     * This unfurled media item is unique in that it only supports attachment references using the attachment://<filename> syntax
     * @type {UnfurledMediaItem}
     */
    this.file = new UnfurledMediaItem(data.file);

    /**
     * Whether the container should be a spoiler (or blurred out). Defaults to false.
     * @type {boolean}
     */
    this.spoiler = data.spoiler ?? false;
  }

  /**
   * Returns the API-compatible JSON for this component
   * @returns {APIFileComponent}
   */
  toJSON() {
    return {
      type: MessageComponentTypes[this.type],
      file: this.file.toJSON(),
      spoiler: this.spoiler,
    };
  }
}

module.exports = FileComponent;
