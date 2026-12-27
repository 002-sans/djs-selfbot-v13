'use strict';

const { setTimeout: sleep } = require('node:timers/promises');

/**
 * Backup pacing comes from `client.options.backups` and applies in both `Sequential` and `Burst`
 * (`Burst` only changes how the REST layer reacts to rate limits).
 * @param {Guild} guild The guild
 * @param {Object} [options] Options
 * @returns {{ batchSize: number, batchDelay: number }}
 */
function resolveBackupPacing(guild, options = {}) {
  const clientBackups = guild.client?.options?.backups ?? {};
  const maxMsg = Number(options.maxMessagesPerChannel);
  const structureOnly = !Number.isNaN(maxMsg) && maxMsg <= 0;

  let batchSize = Math.max(1, Number(options.channels ?? options.channelBatchSize ?? clientBackups.channels ?? 2));
  let batchDelay = Math.max(
    0,
    Number(options.interval ?? options.channelBatchDelay ?? clientBackups.interval ?? 2_000),
  );

  // Create sans historique : métadonnées cache uniquement → lots plus larges, sans pause forcée.
  if (structureOnly) {
    batchSize = Math.max(batchSize, Number(clientBackups.createChannels ?? clientBackups.channels ?? 8));
    if (options.interval === undefined && options.channelBatchDelay === undefined) {
      batchDelay = Math.max(0, Number(clientBackups.createInterval ?? 0));
    }
  }

  return { batchSize, batchDelay };
}

/**
 * Run tasks in fixed-size batches: complete a batch, then wait `interval` before the next.
 * @param {Array<Function>} tasks Tasks to run
 * @param {{ batchSize: number, batchDelay: number }} pacing Size of the batches, and delay between them
 */
async function runInBackupBatches(tasks, pacing) {
  const { batchSize, batchDelay } = pacing;
  for (let i = 0; i < tasks.length; i += batchSize) {
    const batch = tasks.slice(i, i + batchSize);
    await Promise.all(batch.map(task => task().catch(() => null)));
    if (i + batchSize < tasks.length) await sleep(batchDelay);
  }
}

/**
 * Guild restore queue: categories run alone; all channel creates share one global batch + interval stream.
 * @param {Array<Object>} items Items to process
 * @param {{ batchSize: number, batchDelay: number }} pacing Size of the batches, and delay between them
 */
async function runBackupChannelRestore(items, pacing) {
  const { batchSize, batchDelay } = pacing;
  let batch = [];

  const hasChannelWorkAhead = fromIndex => items.slice(fromIndex).some(entry => entry.type === 'channel');

  const flushChannels = async delayAfter => {
    if (!batch.length) return;
    await Promise.all(batch.map(run => run().catch(() => null)));
    batch = [];
    if (delayAfter) await sleep(batchDelay);
  };

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type === 'category') {
      await flushChannels(false);
      await item.run().catch(() => null);
      continue;
    }

    batch.push(item.run);
    if (batch.length >= batchSize) {
      await flushChannels(hasChannelWorkAhead(i + 1));
    }
  }

  await flushChannels(false);
}

module.exports = {
  resolveBackupPacing,
  runInBackupBatches,
  runBackupChannelRestore,
};
