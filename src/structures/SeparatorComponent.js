'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes, SeparatorSpacingSizes } = require('../util/Constants');

/**
 * Adds space, and optionally a line, between components.
 * @extends {BaseMessageComponent}
 */
class SeparatorComponent extends BaseMessageComponent {
  /**
   * @property {number} [spacing] Size of separator padding — SeparatorSpacingSizes.SMALL for small padding, SeparatorSpacingSizes.LARGE for large padding. Defaults to SeparatorSpacingSizes.SMALL
   * @property {boolean} [divider] Whether a visual divider should be displayed in the component. Defaults to true
   */

  /**
   * @param {SeparatorComponent | APISeparatorComponent} [data={}] The data
   */
  constructor(data = {}) {
    super({ type: 'SEPARATOR' });

    this.setup(data);
  }

  setup(data) {
    super.setup(data);
    /**
     * Size of separator padding — SeparatorSpacingSizes.SMALL for small padding, SeparatorSpacingSizes.LARGE for large padding. Defaults to SeparatorSpacingSizes.SMALL
     * @type {number}
     */
    this.spacing = data.spacing ?? SeparatorSpacingSizes.SMALL;

    /**
     * Whether a visual divider should be displayed in the component. Defaults to true
     * @type {boolean}
     */
    this.divider = data.divider ?? true;
  }

  /**
   * Returns the API-compatible JSON for this component
   * @returns {APISeparatorComponent}
   */
  toJSON() {
    return {
      type: MessageComponentTypes[this.type],
      spacing: this.spacing,
      divider: this.divider,
    };
  }
}

module.exports = SeparatorComponent;
