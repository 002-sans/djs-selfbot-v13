'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when the soundboard sounds list of a guild is bulk-updated.
   * @event Client#guildSoundboardSoundsUpdate
   * @param {Object} data { guild_id, soundboard_sounds }
   */
  client.emit(Events.GUILD_SOUNDBOARD_SOUNDS_UPDATE, data);
};
