'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when the user's connected accounts are updated.
   * @event Client#userConnectionsUpdate
   * @param {Object} data Raw connections data
   */
  client.emit(Events.USER_CONNECTIONS_UPDATE, data);
};
