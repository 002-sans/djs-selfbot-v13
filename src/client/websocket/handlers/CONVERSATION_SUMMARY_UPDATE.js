'use strict';

const { Events } = require('../../../util/Constants');

/**
 * Fired when Discord generates or updates an AI conversation summary for a channel.
 * Payload: { guild_id, channel_id, summaries, ... }
 */
module.exports = (client, { d: data }) => {
  /**
   * Emitted when a conversation summary is updated.
   * @event Client#conversationSummaryUpdate
   * @param {Object} data { guild_id, channel_id, summaries }
   */
  client.emit(Events.CONVERSATION_SUMMARY_UPDATE, data);
};
