'use strict';

const {
  fetchChannelPermissions,
  fetchTextChannelData,
  fetchVoiceChannelData,
  fetchBuffer,
} = require('./util');
const { resolveBackupPacing, runInBackupBatches } = require('./pacing');

/**
 * Returns banned members of the guild
 * @param {import('../../structures/Guild').Guild} guild
 * @returns {Promise<Object[]>}
 */
async function getBans(guild) {
  const bans = [];
  const cases = await guild.bans.fetch();

  cases.forEach(ban => {
    bans.push({
      id: ban.user.id,
      reason: ban.reason,
    });
  });

  return bans;
}

/**
 * Returns members of the guild
 * @param {import('../../structures/Guild').Guild} guild
 * @returns {Promise<Object[]>}
 */
async function getMembers(guild) {
  const members = [];

  guild.members.cache.forEach(member => {
    members.push({
      userId: member.user.id,
      username: member.user.username,
      discriminator: member.user.discriminator,
      avatarUrl: member.user.avatarURL(),
      joinedTimestamp: member.joinedTimestamp,
      roles: member.roles.cache.map(role => role.id),
      bot: member.user.bot,
    });
  });

  return members;
}

/**
 * Returns roles of the guild
 * @param {import('../../structures/Guild').Guild} guild
 * @returns {Promise<Object[]>}
 */
async function getRoles(guild) {
  const roles = [];

  guild.roles.cache
    .filter(role => !role.managed)
    .sort((a, b) => b.position - a.position)
    .forEach(role => {
      roles.push({
        oldId: role.id,
        name: role.name,
        color: role.hexColor,
        hoist: role.hoist,
        permissions: role.permissions.bitfield.toString(),
        mentionable: role.mentionable,
        position: role.position,
        isEveryone: guild.id === role.id,
      });
    });

  return roles;
}

/**
 * Returns emojis of the guild
 * @param {import('../../structures/Guild').Guild} guild
 * @param {Object} options
 * @returns {Promise<Object[]>}
 */
async function getEmojis(guild, options) {
  const pacing = resolveBackupPacing(guild, options);
  const entries = [...guild.emojis.cache.values()];
  const emojis = entries.map(() => null);
  const tasks = entries.map((emoji, index) => async () => {
    const emojiData = { name: emoji.name };
    if (options.saveImages === 'base64') {
      emojiData.base64 = (await fetchBuffer(emoji.url)).toString('base64');
    } else {
      emojiData.url = emoji.url;
    }
    emojis[index] = emojiData;
  });

  await runInBackupBatches(tasks, pacing);
  return emojis.filter(Boolean);
}

/**
 * Fetch channel data based on type
 * @param {import('../../structures/GuildChannel')} channel
 * @param {Object} options
 * @returns {Promise<Object>}
 */
async function fetchAnyChannelData(channel, options) {
  if (['GUILD_TEXT', 'GUILD_NEWS'].includes(channel.type)) {
    return fetchTextChannelData(channel, options);
  }

  return fetchVoiceChannelData(channel);
}

/**
 * Returns channels of the guild
 * @param {import('../../structures/Guild').Guild} guild
 * @param {Object} options
 * @returns {Promise<Object>}
 */
async function getChannels(guild, options) {
  const pacing = resolveBackupPacing(guild, options);

  // The client cache may hold only part of the channels (e.g. just categories) depending on
  // gateway/cache settings. Fetch the full list so no channel is silently dropped from the backup.
  await guild.channels.fetch().catch(() => null);
  const allChannels = guild.channels.cache;

  const categories = allChannels
    .filter(ch => ch.type === 'GUILD_CATEGORY')
    .sort((a, b) => a.position - b.position);

  const categoriesResult = categories.map(category => ({
    name: category.name,
    permissions: fetchChannelPermissions(category),
    children: allChannels
      .filter(c => c.parentId === category.id)
      .sort((a, b) => a.position - b.position)
      .map(() => null),
  }));

  const othersChannels = allChannels
    .filter(
      ch =>
        ch.parentId == null &&
        ch.type !== 'GUILD_CATEGORY' &&
        !ch.isThread?.() &&
        ch.type !== 'GUILD_STORE',
    )
    .sort((a, b) => a.position - b.position);

  const othersResult = othersChannels.map(() => null);

  /** @type {Array<() => Promise<void>>} */
  const tasks = [];

  categories.forEach((category, categoryIndex) => {
    const children = allChannels
      .filter(c => c.parentId === category.id)
      .sort((a, b) => a.position - b.position);

    children.forEach((child, childIndex) => {
      tasks.push(async () => {
        categoriesResult[categoryIndex].children[childIndex] = await fetchAnyChannelData(child, options);
      });
    });
  });

  othersChannels.forEach((channel, index) => {
    tasks.push(async () => {
      othersResult[index] = await fetchAnyChannelData(channel, options);
    });
  });

  await runInBackupBatches(tasks, pacing);

  for (const category of categoriesResult) {
    category.children = category.children.filter(Boolean);
  }

  return {
    categories: categoriesResult,
    others: othersResult.filter(Boolean),
  };
}

module.exports = {
  getBans,
  getMembers,
  getRoles,
  getEmojis,
  getChannels,
};
