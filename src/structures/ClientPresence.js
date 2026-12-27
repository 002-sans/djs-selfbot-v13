'use strict';

const { Presence } = require('./Presence');
const { TypeError } = require('../errors');
const { ActivityTypes, Opcodes } = require('../util/Constants');

const CustomStatusActivityTypes = [ActivityTypes.CUSTOM, ActivityTypes[ActivityTypes.CUSTOM]];

/**
 * Options for {@link ClientPresence#set}.
 * @typedef {Object} ClientPresenceSetOptions
 * @property {boolean} [keepCustomStatus=true] Re-inject the cached custom status when the activities array omits one
 */

/**
 * Serializes a single activity for the gateway without mutating the source instance.
 * @param {Object} activity The activity
 * @returns {Object}
 * @private
 */
function activityToWire(activity) {
  if (activity != null && typeof activity.toJSON === 'function') return activity.toJSON();

  const copy = { ...activity };
  copy.type ??= ActivityTypes.PLAYING;
  copy.type = typeof copy.type === 'number' ? copy.type : ActivityTypes[copy.type];

  if (CustomStatusActivityTypes.includes(copy.type)) {
    if (!copy.state) {
      copy.state = copy.name;
      copy.name = 'Custom Status';
    }
  }

  return copy;
}

/**
 * Represents the client's presence.
 * @extends {Presence}
 */
class ClientPresence extends Presence {
  constructor(client, data = {}) {
    super(client, Object.assign(data, { status: data.status ?? 'online', user: { id: null } }));
  }

  /**
   * Sets the client's presence
   * @param {PresenceData} presence The data to set the presence to
   * @param {ClientPresenceSetOptions} [options] Options for this update
   * @returns {ClientPresence}
   */
  set(presence, options = {}) {
    const parsed = this._parse(presence, options);
    const wireActivities = parsed.wireActivities;

    const packet = {
      status: parsed.status,
      since: parsed.since,
      afk: parsed.afk,
      activities: wireActivities,
    };

    if (this.client.ws && typeof this.client.ws.broadcast === 'function') {
      try {
        this.client.ws.broadcast({ op: Opcodes.STATUS_UPDATE, d: packet });
      } catch (err) {
        // Safe catch if broadcast invoked before WebSocket connection is established
      }
    }

    if (this.client.options.warnDuplicateActivities) {
      const seen = new Set();
      for (const activity of wireActivities) {
        const applicationId = activity.application_id ?? activity.applicationId;
        if (!applicationId) continue;
        if (seen.has(applicationId)) {
          this.client.emit(
            'warn',
            `[ClientPresence] Multiple activities share application_id ${applicationId}; Discord only shows one of them.`,
          );
        }
        seen.add(applicationId);
      }
    }

    this._patch({
      status: parsed.status,
      since: parsed.since,
      afk: parsed.afk,
      activities: wireActivities,
    });

    return this;
  }

  /**
   * Parses presence data into a packet ready to be sent to Discord
   * @param {PresenceData} presence The data to parse
   * @param {ClientPresenceSetOptions} [options] Options
   * @returns {APIPresence}
   * @private
   */
  _parse(presence, options = {}) {
    const { status, since, afk, activities } = presence;
    const { keepCustomStatus = true } = options;

    const data = {
      activities: [],
      wireActivities: [],
      afk: typeof afk === 'boolean' ? afk : this.afk,
      since: typeof since === 'number' && !Number.isNaN(since) ? since : 0,
      status: status ?? this.status,
    };

    const existingCustom = this.activities?.find(a => CustomStatusActivityTypes.includes(a.type));

    if (activities?.length) {
      let hasCustom = false;
      const wireActivities = [];

      for (const [i, activity] of activities.entries()) {
        const name = activity?.name;
        if (typeof name !== 'string') throw new TypeError('INVALID_TYPE', `activities[${i}].name`, 'string');

        const type = activity.type ?? ActivityTypes.PLAYING;
        if (CustomStatusActivityTypes.includes(type) || CustomStatusActivityTypes.includes(ActivityTypes[type])) {
          hasCustom = true;
        }

        wireActivities.push(activityToWire(activity));
      }

      if (!hasCustom && keepCustomStatus && existingCustom) {
        wireActivities.unshift(activityToWire(existingCustom));
      }

      data.wireActivities = wireActivities;
    } else if (!activities && this.activities?.length) {
      data.wireActivities = this.activities.map(a => activityToWire(a));
    } else {
      data.wireActivities = [];
    }

    return data;
  }
}

module.exports = ClientPresence;

/* eslint-disable max-len */
/**
 * @external APIPresence
 * @see {@link https://discord.com/developers/docs/rich-presence/how-to#updating-presence-update-presence-payload-fields}
 */
