'use strict';

const EventEmitter = require('events');
const { Buffer } = require('node:buffer');
const Davey = require('@snazzah/davey');

const TRANSITION_EXPIRY = 10;
const TRANSITION_EXPIRY_PENDING_DOWNGRADE = 24;
const DEFAULT_DECRYPTION_FAILURE_TOLERANCE = 36;

const SILENCE_FRAME = Buffer.from([0xf8, 0xff, 0xfe]);

function getMaxProtocolVersion() {
  return Davey.DAVE_PROTOCOL_VERSION ?? 0;
}

/**
 * Manages the DAVE protocol: end-to-end encryption of the voice connections.
 * @extends {EventEmitter}
 */
class DAVESession extends EventEmitter {
  /**
   * @param {number} protocolVersion Version of the DAVE protocol (0 when disabled)
   * @param {Snowflake} userId ID of the client user
   * @param {Snowflake} channelId ID of the voice channel
   * @param {Object} [options={}] Options
   * @param {number} [options.decryptionFailureTolerance=36] Consecutive failures allowed before recovering the session
   */
  constructor(protocolVersion, userId, channelId, options = {}) {
    super();
    this.protocolVersion = protocolVersion;
    this.userId = userId;
    this.channelId = channelId;
    this.failureTolerance = options.decryptionFailureTolerance ?? DEFAULT_DECRYPTION_FAILURE_TOLERANCE;
    this.pendingTransitions = new Map();
    this.downgraded = false;
    this.consecutiveFailures = 0;
    this.reinitializing = false;
    this.lastTransitionId = undefined;
    this.session = undefined;
  }

  /**
   * Voice privacy code of the call, `null` when the call is not encrypted
   * @type {?string}
   * @readonly
   */
  get voicePrivacyCode() {
    if (this.protocolVersion === 0 || !this.session?.voicePrivacyCode) return null;
    return this.session.voicePrivacyCode;
  }

  /**
   * Gets the verification code of a user.
   * @param {Snowflake} userId ID of the user
   * @returns {Promise<string>}
   */
  async getVerificationCode(userId) {
    if (!this.session) throw new Error('Session not available');
    return this.session.getVerificationCode(userId);
  }

  /**
   * Creates or resets the MLS session.
   * @returns {void}
   */
  reinit() {
    if (this.protocolVersion > 0) {
      if (this.session) {
        this.session.reinit(this.protocolVersion, this.userId, this.channelId);
        this.emit('debug', `Session reinitialized for protocol version ${this.protocolVersion}`);
      } else {
        this.session = new Davey.DAVESession(this.protocolVersion, this.userId, this.channelId);
        this.emit('debug', `Session initialized for protocol version ${this.protocolVersion}`);
      }
      this.emit('keyPackage', this.session.getSerializedKeyPackage());
    } else if (this.session) {
      this.session.reset();
      this.session.setPassthroughMode(true, TRANSITION_EXPIRY);
      this.emit('debug', 'Session reset');
    }
  }

  /**
   * Sets the MLS external sender.
   * @param {Buffer} externalSender Data of the external sender
   * @returns {void}
   */
  setExternalSender(externalSender) {
    if (!this.session) throw new Error('No session available');
    try {
      this.session.setExternalSender(externalSender);
      this.emit('debug', 'Set MLS external sender');
    } catch (error) {
      if (String(error).includes('AlreadyInGroup')) {
        this.emit('debug', 'MLS external sender already set, skipping');
        return;
      }
      throw error;
    }
  }

  /**
   * Prepares a transition to another protocol version.
   * @param {Object} data Data sent by Discord
   * @returns {boolean} Whether Discord must be told that the client is ready
   */
  prepareTransition(data) {
    this.emit('debug', `Preparing for transition (${data.transition_id}, v${data.protocol_version})`);
    this.pendingTransitions.set(data.transition_id, data.protocol_version);

    if (data.transition_id === 0) {
      this.executeTransition(data.transition_id);
    } else {
      if (data.protocol_version === 0) this.session?.setPassthroughMode(true, TRANSITION_EXPIRY_PENDING_DOWNGRADE);
      return true;
    }

    return false;
  }

  /**
   * Executes a prepared transition.
   * @param {number} transitionId ID of the transition
   * @returns {boolean} Whether the transition was executed
   */
  executeTransition(transitionId) {
    this.emit('debug', `Executing transition (${transitionId})`);
    if (!this.pendingTransitions.has(transitionId)) {
      this.emit('debug', `Received execute transition, but we don't have a pending transition for ${transitionId}`);
      return false;
    }

    const oldVersion = this.protocolVersion;
    this.protocolVersion = this.pendingTransitions.get(transitionId);

    if (oldVersion !== this.protocolVersion && this.protocolVersion === 0) {
      this.downgraded = true;
      this.emit('debug', 'Session downgraded');
    } else if (transitionId > 0 && this.downgraded) {
      this.downgraded = false;
      this.session?.setPassthroughMode(true, TRANSITION_EXPIRY);
      this.emit('debug', 'Session upgraded');
    }

    this.reinitializing = false;
    this.lastTransitionId = transitionId;
    this.emit('debug', `Transition executed (v${oldVersion} -> v${this.protocolVersion}, id: ${transitionId})`);
    this.pendingTransitions.delete(transitionId);
    return true;
  }

  /**
   * Prepares a new MLS epoch.
   * @param {Object} data Data sent by Discord
   * @returns {void}
   */
  prepareEpoch(data) {
    this.emit('debug', `Preparing for epoch (${data.epoch})`);
    if (data.epoch === 1) {
      this.protocolVersion = data.protocol_version;
      this.reinit();
    }
  }

  /**
   * Resets the session after an invalid transition.
   * @param {number} transitionId ID of the transition
   * @returns {void}
   */
  recoverFromInvalidTransition(transitionId) {
    if (this.reinitializing) return;
    this.emit('debug', `Invalidating transition ${transitionId}`);
    this.reinitializing = true;
    this.consecutiveFailures = 0;
    this.emit('invalidateTransition', transitionId);
    this.reinit();
  }

  /**
   * Processes MLS proposals.
   * @param {Buffer} payload Data sent by Discord
   * @param {Iterable<Snowflake>} connectedClients IDs of the connected users
   * @returns {?Buffer} Commit to send to Discord, if any
   */
  processProposals(payload, connectedClients) {
    if (!this.session) throw new Error('No session available');
    try {
      const optype = payload.readUInt8(0);
      const { commit, welcome } = this.session.processProposals(
        optype,
        payload.subarray(1),
        Array.from(connectedClients),
      );
      this.emit('debug', 'MLS proposals processed');
      if (!commit) return null;
      return welcome ? Buffer.concat([commit, welcome]) : commit;
    } catch (error) {
      this.emit('debug', `MLS proposals errored: ${error}`);
      return null;
    }
  }

  /**
   * Processes an MLS commit.
   * @param {Buffer} payload Data sent by Discord
   * @returns {{ transitionId: number, success: boolean }}
   */
  processCommit(payload) {
    if (!this.session) throw new Error('No session available');
    const transitionId = payload.readUInt16BE(0);
    try {
      this.session.processCommit(payload.subarray(2));
      if (transitionId === 0) {
        this.reinitializing = false;
        this.lastTransitionId = transitionId;
      } else {
        this.pendingTransitions.set(transitionId, this.protocolVersion);
      }
      this.emit('debug', `MLS commit processed (transition id: ${transitionId})`);
      return { transitionId, success: true };
    } catch (error) {
      this.emit('debug', `MLS commit errored from transition ${transitionId}: ${error}`);
      this.recoverFromInvalidTransition(transitionId);
      return { transitionId, success: false };
    }
  }

  /**
   * Processes an MLS welcome.
   * @param {Buffer} payload Data sent by Discord
   * @returns {{ transitionId: number, success: boolean }}
   */
  processWelcome(payload) {
    if (!this.session) throw new Error('No session available');
    const transitionId = payload.readUInt16BE(0);
    try {
      this.session.processWelcome(payload.subarray(2));
      if (transitionId === 0) {
        this.reinitializing = false;
        this.lastTransitionId = transitionId;
      } else {
        this.pendingTransitions.set(transitionId, this.protocolVersion);
      }
      this.emit('debug', `MLS welcome processed (transition id: ${transitionId})`);
      return { transitionId, success: true };
    } catch (error) {
      this.emit('debug', `MLS welcome errored from transition ${transitionId}: ${error}`);
      this.recoverFromInvalidTransition(transitionId);
      return { transitionId, success: false };
    }
  }

  /**
   * Encrypts an Opus packet.
   * @param {Buffer} packet Packet to encrypt
   * @returns {Buffer} The packet, unchanged when the session is not ready
   */
  encrypt(packet) {
    if (this.protocolVersion === 0 || !this.session?.ready || packet.equals(SILENCE_FRAME)) return packet;
    return this.session.encryptOpus(packet);
  }

  /**
   * Encrypts a video packet.
   * @param {Buffer} packet Packet to encrypt
   * @param {string} [codec='H264'] `H264`, `H265`, `VP8` or `AV1`
   * @returns {Buffer} The packet, unchanged when the session is not ready
   */
  encryptVideo(packet, codec = 'H264') {
    if (this.protocolVersion === 0 || !this.session?.ready) return packet;
    const codecMap = {
      H264: Davey.Codec.H264,
      VP8: Davey.Codec.VP8,
      H265: Davey.Codec.H265,
      AV1: Davey.Codec.AV1,
    };
    return this.session.encrypt(Davey.MediaType.VIDEO, codecMap[codec] ?? Davey.Codec.UNKNOWN, packet);
  }

  /**
   * Decrypts an audio packet.
   * @param {Buffer} packet Packet to decrypt
   * @param {Snowflake} userId ID of the user who sent it
   * @returns {?Buffer} `null` when the packet cannot be decrypted
   */
  decrypt(packet, userId) {
    const canDecrypt = this.session?.ready && (this.protocolVersion !== 0 || this.session?.canPassthrough(userId));
    if (packet.equals(SILENCE_FRAME) || !canDecrypt || !this.session) return packet;
    try {
      const buffer = this.session.decrypt(userId, Davey.MediaType.AUDIO, packet);
      this.consecutiveFailures = 0;
      return buffer;
    } catch (error) {
      if (!this.reinitializing && this.pendingTransitions.size === 0) {
        this.consecutiveFailures++;
        this.emit('debug', `Failed to decrypt a packet (${this.consecutiveFailures} consecutive fails)`);
        if (this.consecutiveFailures > this.failureTolerance) {
          if (this.lastTransitionId) this.recoverFromInvalidTransition(this.lastTransitionId);
          else throw error;
        }
      } else if (this.reinitializing) {
        this.emit('debug', 'Failed to decrypt a packet (reinitializing session)');
      } else if (this.pendingTransitions.size > 0) {
        this.emit('debug', `Failed to decrypt a packet (${this.pendingTransitions.size} pending transition[s])`);
      }
    }
    return null;
  }

  /**
   * Resets the MLS session.
   * @returns {void}
   */
  destroy() {
    try {
      this.session?.reset();
    } catch {
      // The session is already unusable
    }
  }
}

module.exports = { DAVESession, getMaxProtocolVersion };
