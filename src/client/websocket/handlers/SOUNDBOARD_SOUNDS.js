'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when the client receives a soundboard sounds response.
   * @event Client#soundboardSounds
   * @param {Object} data { soundboard_sounds }
   */
  client.emit(Events.SOUNDBOARD_SOUNDS, data);
};
