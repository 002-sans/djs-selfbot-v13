'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when a soundboard sound is deleted from a guild.
   * @event Client#guildSoundboardSoundDelete
   * @param {Object} data { sound_id, guild_id }
   */
  client.emit(Events.GUILD_SOUNDBOARD_SOUND_DELETE, data);
};
