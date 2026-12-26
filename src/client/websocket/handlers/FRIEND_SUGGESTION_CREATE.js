'use strict';

const { Events } = require('../../../util/Constants');

/**
 * Fired when Discord suggests a new friend.
 * Payload: { suggested_user, reasons, ... }
 */
module.exports = (client, { d: data }) => {
  /**
   * Emitted when a friend suggestion is created.
   * @event Client#friendSuggestionCreate
   * @param {Object} data { suggested_user, reasons }
   */
  client.emit(Events.FRIEND_SUGGESTION_CREATE, data);
};
