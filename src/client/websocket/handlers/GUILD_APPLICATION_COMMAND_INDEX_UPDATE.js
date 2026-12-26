'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when a guild's application command index is updated.
   * @event Client#guildApplicationCommandIndexUpdate
   * @param {Object} data { guild_id, application_command_counts }
   */
  client.emit(Events.GUILD_APPLICATION_COMMAND_INDEX_UPDATE, data);
};
