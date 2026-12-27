'use strict';

/** Salon temporaire pendant le load Communauté (supprimé à la fin du restore salons). */
const TEMP_COMMUNITY_HOLD_CHANNEL = 'terminal';

/** @deprecated Nom d’ancienne catégorie hold — conservé pour rétro-compat des backups/scripts. */
const TEMP_COMMUNITY_CATEGORY_NAME = '︲djs-backup-community-hold';

/**
 * @param {Object} backupData Data of the backup
 * @returns {boolean}
 */
function isCommunityEnabled(backupData) {
  return Boolean(backupData?.community?.enabled);
}

/**
 * @param {Object} channelData Saved data of the channel
 * @returns {boolean}
 */
function isCommunityChannelData(channelData) {
  return !!(channelData?.rulesChannel || channelData?.publicUpdatesChannel || channelData?.safetyAlertsChannel);
}

/**
 * @param {Object | undefined} channels Saved channels
 * @returns {Object[]}
 */
function flattenChannelData(channels) {
  const out = [];
  if (!channels) return out;
  for (const ch of channels.others ?? []) {
    if (ch?.name) out.push(ch);
  }
  for (const cat of channels.categories ?? []) {
    for (const child of cat.children ?? []) {
      if (child?.name) out.push(child);
    }
  }
  return out;
}

/**
 * @param {Object} backupData Data of the backup
 * @returns {Object[]}
 */
function collectCommunityChannelData(backupData) {
  if (!isCommunityEnabled(backupData)) return [];
  return flattenChannelData(backupData.channels).filter(isCommunityChannelData);
}

/**
 * @param {Object} backupData Data of the backup
 * @returns {Set<string>}
 */
function getCommunityReservedNames(backupData) {
  const names = new Set();
  for (const ch of collectCommunityChannelData(backupData)) {
    names.add(ch.name);
  }
  return names;
}

/**
 * Applique le type Communauté Discord au salon fraîchement créé (rules / annonces / alertes).
 * @param {Guild} guild The guild
 * @param {GuildChannel} channel The channel
 * @param {Object} channelData Saved data of the channel
 */
async function applyCommunityChannelType(guild, channel, channelData) {
  if (!channel || !channelData) return;
  try {
    if (channelData.rulesChannel) await guild.setRulesChannel(channel.id);
    if (channelData.publicUpdatesChannel) await guild.setPublicUpdatesChannel(channel.id);
    if (channelData.safetyAlertsChannel) await guild.setSafetyAlertsChannel(channel.id);
  } catch {
    // Best-effort : Discord peut refuser si la communauté n’est pas encore activée.
  }
}

module.exports = {
  TEMP_COMMUNITY_HOLD_CHANNEL,
  TEMP_COMMUNITY_CATEGORY_NAME,
  isCommunityEnabled,
  isCommunityChannelData,
  collectCommunityChannelData,
  getCommunityReservedNames,
  flattenChannelData,
  applyCommunityChannelType,
};
