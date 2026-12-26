'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when a soundboard sound is updated in a guild.
   * @event Client#guildSoundboardSoundUpdate
   * @param {Object} data Raw soundboard sound data
   */
  client.emit(Events.GUILD_SOUNDBOARD_SOUND_UPDATE, data);
};
