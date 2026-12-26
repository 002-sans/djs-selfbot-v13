'use strict';

const { Events } = require('../../../util/Constants');

/**
 * Passive guild member list update — Discord sends these for large guilds
 * instead of individual GUILD_MEMBER_UPDATE events.
 * Payload: { guild_id, channels, members, voice_states, ... }
 */
module.exports = (client, { d: data }) => {
  // Update voice states from passive data
  if (data.voice_states && data.guild_id) {
    const guild = client.guilds.cache.get(data.guild_id);
    if (guild) {
      for (const vs of data.voice_states) {
        guild.voiceStates._add(vs);
      }
    }
  }

  // Update member data
  if (data.members && data.guild_id) {
    const guild = client.guilds.cache.get(data.guild_id);
    if (guild) {
      for (const member of data.members) {
        guild.members._add(member);
      }
    }
  }

  /**
   * Emitted when a passive member list update is received for a guild.
   * @event Client#passiveUpdateV2
   * @param {Object} data Raw passive update data { guild_id, channels, members, voice_states }
   */
  client.emit(Events.PASSIVE_UPDATE_V2, data);
};
