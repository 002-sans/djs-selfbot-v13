'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Groups components in a box, with an optional accent color.
 * @extends {BaseMessageComponent}
 */
class ContainerComponent extends BaseMessageComponent {
  /**
   * A component that can be placed in a {@link ContainerComponent}.
   * @typedef {MessageActionRow|TextDisplayComponent|SectionComponent|MediaGalleryComponent|SeparatorComponent|FileComponent} ContainerComponents
   * @property {ContainerComponents[]} [components] Components of the type action row, text display, section, media gallery, separator, or file
   * @property {number} [accent_color] Color for the accent on the container as RGB from 0x000000 to 0xFFFFFF
   * @property {boolean} [spoiler] Whether the container should be a spoiler (or blurred out). Defaults to false.
   */

  /**
   * @param {ContainerComponent | APIContainerComponent} [data={}] The data
   * @param {Client} [client] The client constructing this component, if provided
   */
  constructor(data = {}, client = null) {
    super({ type: 'CONTAINER' });

    this.setup(data, client);
  }

  setup(data, client = null) {
    super.setup(data);
    /**
     * Components of the type action row, text display, section, media gallery, separator, or file
     * @type {ContainerComponents[]}
     */
    this.components = data.components?.map(c => BaseMessageComponent.create(c, client)).filter(Boolean) ?? [];

    /**
     * Color for the accent on the container as RGB from 0x000000 to 0xFFFFFF
     * @type {number}
     */
    this.accentColor = data.accent_color ?? data.accentColor ?? null;

    /**
     * Whether the container should be a spoiler (or blurred out). Defaults to false.
     * @type {boolean}
     */
    this.spoiler = data.spoiler ?? false;
  }

  /**
   * The hex accent color of this container
   * @type {?string}
   * @readonly
   */
  get hexAccentColor() {
    return typeof this.accentColor === 'number'
      ? `#${this.accentColor.toString(16).padStart(6, '0')}`
      : this.accentColor ?? null;
  }

  /**
   * Returns the API-compatible JSON for this component
   * @returns {APIContainerComponent}
   */
  toJSON() {
    return {
      type: MessageComponentTypes[this.type],
      components: this.components.map(c => c.toJSON()),
      accent_color: this.accentColor,
      spoiler: this.spoiler,
    };
  }
}

module.exports = ContainerComponent;
