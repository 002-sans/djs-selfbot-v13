'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when an auth session change is detected (password change, MFA toggle, etc.).
   * @event Client#authSessionChange
   * @param {Object} data Raw auth session data
   */
  client.emit(Events.AUTH_SESSION_CHANGE, data);
};
