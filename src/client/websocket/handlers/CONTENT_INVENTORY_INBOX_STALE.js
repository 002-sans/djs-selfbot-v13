'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when the content inventory inbox becomes stale.
   * @event Client#contentInventoryInboxStale
   * @param {Object} data Raw data
   */
  client.emit(Events.CONTENT_INVENTORY_INBOX_STALE, data);
};
