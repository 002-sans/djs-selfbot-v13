'use strict';

const { Events } = require('../../../util/Constants');

/**
 * Fired when a recent mention is dismissed from the inbox.
 * Payload: { message_id }
 */
module.exports = (client, { d: data }) => {
  /**
   * Emitted when a recent mention is deleted from the inbox.
   * @event Client#recentMentionDelete
   * @param {Object} data { message_id }
   */
  client.emit(Events.RECENT_MENTION_DELETE, data);
};
