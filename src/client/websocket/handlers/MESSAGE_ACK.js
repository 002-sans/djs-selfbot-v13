'use strict';

const { Events } = require('../../../util/Constants');

/**
 * Fired when a message is marked as read.
 * Payload: { channel_id, message_id, version, ... }
 */
module.exports = (client, { d: data }) => {
  /**
   * Emitted when a message is acknowledged (marked as read).
   * @event Client#messageAck
   * @param {Object} data Raw ack data { channel_id, message_id, version, ... }
   */
  client.emit(Events.MESSAGE_ACK, data);
};
