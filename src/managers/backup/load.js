'use strict';

const { Buffer } = require('node:buffer');
const { setTimeout } = require('node:timers');
const {
  TEMP_COMMUNITY_HOLD_CHANNEL,
  isCommunityEnabled,
  isCommunityChannelData,
  collectCommunityChannelData,
  getCommunityReservedNames,
  applyCommunityChannelType,
} = require('./community');
const { resolveBackupPacing, runInBackupBatches, runBackupChannelRestore } = require('./pacing');
const { loadCategory, loadChannel } = require('./util');
const Permissions = require('../../util/Permissions');

/**
 * Restores the guild configuration
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @returns {Promise<void>}
 */
async function loadConfig(guild, backupData) {
  const configPromises = [];

  if (backupData.name) configPromises.push(guild.setName(backupData.name));
  if (backupData.iconBase64) {
    configPromises.push(guild.setIcon(Buffer.from(backupData.iconBase64, 'base64')));
  } else if (backupData.iconURL) {
    configPromises.push(guild.setIcon(backupData.iconURL));
  }
  if (backupData.splashBase64) {
    configPromises.push(guild.setSplash(Buffer.from(backupData.splashBase64, 'base64')));
  } else if (backupData.splashURL) {
    configPromises.push(guild.setSplash(backupData.splashURL));
  }
  if (backupData.bannerBase64) {
    configPromises.push(guild.setBanner(Buffer.from(backupData.bannerBase64, 'base64')));
  } else if (backupData.bannerURL) {
    configPromises.push(guild.setBanner(backupData.bannerURL));
  }
  if (backupData.verificationLevel) {
    configPromises.push(guild.setVerificationLevel(backupData.verificationLevel));
  }
  if (backupData.defaultMessageNotifications) {
    configPromises.push(guild.setDefaultMessageNotifications(backupData.defaultMessageNotifications));
  }

  const changeableExplicitLevel = guild.features.includes('COMMUNITY');
  if (backupData.explicitContentFilter && changeableExplicitLevel) {
    configPromises.push(guild.setExplicitContentFilter(backupData.explicitContentFilter));
  }

  await Promise.all(configPromises);
}

/**
 * Restore the guild roles
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @param {Object} [options={}] Restore options
 * @returns {Promise<void>}
 */
async function loadRoles(guild, backupData, options = {}) {
  const pacing = resolveBackupPacing(guild, options);
  const tasks = backupData.roles.map(roleData => () => {
    if (roleData.isEveryone) {
      return guild.roles.cache.get(guild.id).edit({
        name: roleData.name,
        colors: { primaryColor: roleData.color },
        permissions: BigInt(roleData.permissions),
        mentionable: roleData.mentionable,
      });
    }
    return guild.roles.create({
      name: roleData.name,
      colors: { primaryColor: roleData.color },
      hoist: roleData.hoist,
      permissions: BigInt(roleData.permissions),
      mentionable: roleData.mentionable,
    });
  });

  await runInBackupBatches(tasks, pacing);
}

/**
 * Set the community channels, then delete the temporary channel
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @param {Map<string, Object>} communityChannelMap Restored community channels
 * @param {?GuildChannel} terminalHold Temporary channel to delete
 * @returns {Promise<void>}
 */
async function finalizeCommunityHold(guild, backupData, communityChannelMap, terminalHold) {
  const rulesCh = [...communityChannelMap.values()].find(e => e.meta?.rulesChannel)?.channel;
  const updatesCh = [...communityChannelMap.values()].find(e => e.meta?.publicUpdatesChannel)?.channel;

  if (rulesCh && updatesCh) {
    await guild.setCommunity(true, updatesCh, rulesCh, 'Backup').catch(() => {});
    backupData._communityRestoredViaHold = true;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  const safetyCh = [...communityChannelMap.values()].find(e => e.meta?.safetyAlertsChannel)?.channel;
  if (safetyCh) await guild.setSafetyAlertsChannel(safetyCh, 'Backup').catch(() => {});

  for (const { channel, meta } of communityChannelMap.values()) {
    if (!channel) continue;
    const parent = meta.parent && guild.channels.cache.find(c => c.type === 'GUILD_CATEGORY' && c.name === meta.parent);
    if (parent) await channel.setParent(parent, { lockPermissions: false }).catch(() => {});
    else if (channel.parentId) await channel.setParent(null, { lockPermissions: false }).catch(() => {});
    if (meta.position != null) await channel.setPosition(Number(meta.position)).catch(() => {});
  }

  if (terminalHold) await terminalHold.delete().catch(() => {});
}

/**
 * Restore the guild channels
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @param {Object} options Options
 * @returns {Promise<void>}
 */
async function loadChannels(guild, backupData, options) {
  const pacing = resolveBackupPacing(guild, {
    ...options,
    channels: options.restoreChannels ?? options.channels ?? 2,
    interval: options.restoreInterval ?? options.channelBatchDelay ?? options.interval ?? 2_000,
    channelBatchDelay: options.restoreInterval ?? options.channelBatchDelay ?? options.interval ?? 2_000,
  });

  const reserved = getCommunityReservedNames(backupData);
  const communityOpts = { ...options, deferCommunityLink: true };
  const communityChannelMap = new Map();
  let terminalHold = null;

  /** @type {Array<Object>} */
  const items = [];

  const useCommunityHold = isCommunityEnabled(backupData) && reserved.size > 0;
  if (useCommunityHold) {
    items.push({
      type: 'channel',
      run: async () => {
        terminalHold = await guild.channels
          .create(TEMP_COMMUNITY_HOLD_CHANNEL, { type: 'GUILD_TEXT' })
          .catch(() => null);
      },
    });
    for (const channelData of collectCommunityChannelData(backupData)) {
      items.push({
        type: 'channel',
        run: async () => {
          const channel = await loadChannel(channelData, guild, null, communityOpts);
          if (channel) {
            communityChannelMap.set(channelData.name, { channel, meta: channelData });
            await applyCommunityChannelType(guild, channel, channelData);
          }
        },
      });
    }
  }

  for (const categoryData of backupData.channels.categories) {
    if (!categoryData.name) continue;
    let category = null;
    items.push({
      type: 'category',
      run: async () => {
        category = await loadCategory(categoryData, guild).catch(() => null);
      },
    });
    for (const channelData of categoryData.children) {
      if (!channelData.name || reserved.has(channelData.name)) continue;
      items.push({
        type: 'channel',
        run: async () => {
          if (!category) category = await loadCategory(categoryData, guild).catch(() => null);
          if (!category) return null;
          return loadChannel(channelData, guild, category, options);
        },
      });
    }
  }

  for (const channelData of backupData.channels.others) {
    if (!channelData.name || reserved.has(channelData.name)) continue;
    if (isCommunityChannelData(channelData) && isCommunityEnabled(backupData)) continue;
    items.push({
      type: 'channel',
      run: () => loadChannel(channelData, guild, null, options),
    });
  }

  await runBackupChannelRestore(items, pacing);

  if (communityChannelMap.size) {
    await finalizeCommunityHold(guild, backupData, communityChannelMap, terminalHold);
  } else if (terminalHold) {
    await terminalHold.delete().catch(() => {});
  }
}

/**
 * Restore the afk configuration
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @returns {Promise<void>}
 */
async function loadAFK(guild, backupData) {
  if (!backupData.afk) return;

  await Promise.all([
    guild.setAFKChannel(guild.channels.cache.find(ch => ch.name === backupData.afk.name && ch.type === 'GUILD_VOICE')),
    guild.setAFKTimeout(backupData.afk.timeout),
  ]);
}

/**
 * Restore guild emojis
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @param {Object} [options={}] Restore options
 * @returns {Promise<void>}
 */
async function loadEmojis(guild, backupData, options = {}) {
  const pacing = resolveBackupPacing(guild, options);
  const tasks = backupData.emojis.map(emoji => () => {
    if (emoji.url) return guild.emojis.create(emoji.url, emoji.name);
    if (emoji.base64) return guild.emojis.create(Buffer.from(emoji.base64, 'base64'), emoji.name);
    return Promise.resolve();
  });
  await runInBackupBatches(tasks, pacing);
}

/**
 * Restore guild bans
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @param {Object} [options={}] Restore options
 * @returns {Promise<void>}
 */
async function loadBans(guild, backupData, options = {}) {
  const pacing = resolveBackupPacing(guild, options);
  const tasks = backupData.bans.map(
    ban => () =>
      guild.members.ban(ban.id, {
        reason: ban.reason,
      }),
  );
  await runInBackupBatches(tasks, pacing);
}

/**
 * Restore embed channel configuration
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @returns {Promise<void>}
 */
async function loadEmbedChannel(guild, backupData) {
  if (!backupData.widget) return;

  const channel = backupData.widget.channel
    ? guild.channels.cache.find(ch => ch.name === backupData.widget.channel) ?? null
    : null;
  const enabled = Boolean(backupData.widget.enabled);

  // Nothing to change: avoid the heavily sublimited PATCH /guilds/:id/widget.
  if (guild.widgetEnabled === enabled && (guild.widgetChannelId ?? null) === (channel?.id ?? null)) return;

  // The widget route can return a very long retry_after (and rejects as RateLimitError in Burst):
  // never let it fail the whole restore.
  try {
    await guild.setWidgetSettings({ enabled, channel });
  } catch {
    // Widget settings are best-effort.
  }
}

/**
 * Restore community settings
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @returns {Promise<void>}
 */
async function loadCommunity(guild, backupData) {
  if (!backupData.community) return;
  if (backupData._communityRestoredViaHold) return;

  const rulesChannelData =
    backupData.channels.categories
      .find(c => c.children.find(ch => ch.rulesChannel))
      ?.children.find(ch => ch.rulesChannel) || backupData.channels.others.find(c => c.rulesChannel);
  const publicUpdatesChannelData =
    backupData.channels.categories
      .find(c => c.children.find(ch => ch.publicUpdatesChannel))
      ?.children.find(ch => ch.publicUpdatesChannel) || backupData.channels.others.find(c => c.publicUpdatesChannel);

  try {
    const isCommunityEnabled = guild.features.includes('COMMUNITY');
    const shouldBeCommunityEnabled = backupData.community.enabled;

    if (shouldBeCommunityEnabled && !isCommunityEnabled) {
      const rulesChannel =
        rulesChannelData &&
        guild.channels.cache.find(ch => ch.name === rulesChannelData.name && ch.type === 'GUILD_TEXT');
      const publicUpdatesChannel =
        publicUpdatesChannelData &&
        guild.channels.cache
          .filter(
            ch => ch.name === publicUpdatesChannelData.name && ch.type === 'GUILD_TEXT' && ch.id !== rulesChannel?.id,
          )
          .first();

      if (rulesChannel && publicUpdatesChannel) {
        await guild.setCommunity(true, publicUpdatesChannel, rulesChannel, 'Backup');
        await new Promise(resolve => setTimeout(resolve, 3000));
      }
    } else if (shouldBeCommunityEnabled && isCommunityEnabled) {
      const currentRulesChannel = guild.rulesChannel;
      const currentPublicUpdatesChannel = guild.publicUpdatesChannel;

      const newRulesChannel = rulesChannelData && guild.channels.cache.find(ch => ch.name === rulesChannelData.name);
      const newPublicUpdatesChannel =
        publicUpdatesChannelData && guild.channels.cache.find(ch => ch.name === publicUpdatesChannelData.name);

      const rulesChannelChanged = newRulesChannel && currentRulesChannel?.id !== newRulesChannel.id;
      const updatesChannelChanged =
        newPublicUpdatesChannel && currentPublicUpdatesChannel?.id !== newPublicUpdatesChannel.id;

      if ((rulesChannelChanged || updatesChannelChanged) && newRulesChannel && newPublicUpdatesChannel) {
        await guild.setRulesChannel(newRulesChannel.id).catch(() => false);
        await guild.setPublicUpdatesChannel(newPublicUpdatesChannel.id).catch(() => false);
        currentPublicUpdatesChannel?.delete().catch(() => false);
        currentRulesChannel?.delete().catch(() => false);
      }
    } else if (!shouldBeCommunityEnabled && isCommunityEnabled) {
      await guild.setCommunity(false, null, null, 'Backup');
    }
  } catch {
    // Ignore community restore errors
  }
}

/**
 * Restore role channel permissions
 * @param {Guild} guild The guild
 * @param {Object} backupData Data of the backup
 * @returns {Promise<void>}
 */
async function loadRoleChannelPermissions(guild, backupData) {
  for (const roleData of backupData.roles) {
    if (!roleData.channelPermissions) continue;

    let role = guild.roles.cache.find(r => r.name === roleData.name);
    if (!role && roleData.isEveryone) role = guild.roles.cache.get(guild.id);
    if (!role) continue;

    for (const [channelName, permissions] of Object.entries(roleData.channelPermissions)) {
      const channel = guild.channels.cache.find(c => c.name === channelName);
      if (!channel) continue;

      try {
        await channel.permissionOverwrites.edit(role.id, {
          allow: Permissions.resolve(permissions.allow),
          deny: Permissions.resolve(permissions.deny),
        });
        await new Promise(resolve => setTimeout(resolve, 200));
      } catch {
        // Continue with next permission
      }
    }
  }
}

module.exports = {
  loadConfig,
  loadRoles,
  loadChannels,
  loadAFK,
  loadEmojis,
  loadBans,
  loadEmbedChannel,
  loadCommunity,
  loadRoleChannelPermissions,
};
