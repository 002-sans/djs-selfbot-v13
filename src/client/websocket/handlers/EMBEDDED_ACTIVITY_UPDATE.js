'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when an embedded activity (Activity in voice channel) is updated.
   * @event Client#embeddedActivityUpdate
   * @param {Object} data { guild_id, channel_id, embedded_activity, users, ... }
   */
  client.emit(Events.EMBEDDED_ACTIVITY_UPDATE, data);
};
