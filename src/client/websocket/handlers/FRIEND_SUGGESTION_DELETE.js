'use strict';

const { Events } = require('../../../util/Constants');

/**
 * Fired when a friend suggestion is dismissed.
 * Payload: { suggested_user_id }
 */
module.exports = (client, { d: data }) => {
  /**
   * Emitted when a friend suggestion is deleted/dismissed.
   * @event Client#friendSuggestionDelete
   * @param {Object} data { suggested_user_id }
   */
  client.emit(Events.FRIEND_SUGGESTION_DELETE, data);
};
