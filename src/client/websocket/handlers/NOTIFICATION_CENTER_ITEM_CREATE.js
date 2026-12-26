'use strict';

const { Events } = require('../../../util/Constants');

module.exports = (client, { d: data }) => {
  /**
   * Emitted when a notification center item is created (e.g. new highlights).
   * @event Client#notificationCenterItemCreate
   * @param {Object} data Raw notification center item
   */
  client.emit(Events.NOTIFICATION_CENTER_ITEM_CREATE, data);
};
