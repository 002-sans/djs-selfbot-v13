'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Displays markdown text.
 * @extends {BaseMessageComponent}
 */
class TextDisplayComponent extends BaseMessageComponent {
  /**
   * @property {string} [content] Text that will be displayed similar to a message
   */

  /**
   * @param {TextDisplayComponent | APITextDisplayComponent} [data={}] The data
   */
  constructor(data = {}) {
    super({ type: 'TEXT_DISPLAY' });

    this.setup(data);
  }

  setup(data) {
    super.setup(data);
    /**
     * Text that will be displayed similar to a message
     * @type {string}
     */
    this.content = data.content ?? null;
  }

  /**
   * Returns the API-compatible JSON for this component
   * @returns {APITextDisplayComponent}
   */
  toJSON() {
    return {
      type: MessageComponentTypes[this.type],
      content: this.content,
    };
  }
}

module.exports = TextDisplayComponent;
