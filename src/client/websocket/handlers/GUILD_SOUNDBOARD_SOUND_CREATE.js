'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when a soundboard sound is created in a guild.
   * @event Client#guildSoundboardSoundCreate
   * @param {Object} data Raw soundboard sound data
   */
  client.emit(Events.GUILD_SOUNDBOARD_SOUND_CREATE, data);
};
