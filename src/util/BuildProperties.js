'use strict';

const { randomUUID } = require('node:crypto');
const { readFileSync, renameSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const process = require('node:process');
const { setInterval, clearInterval } = require('node:timers');
const { request } = require('undici');
const { Error, TypeError } = require('../errors');

const API_TYPES = { web: 'web', desktop: 'windows' };

const config = {
  api: 'https://cordapi.dolfi.es/api/v2/properties',
  electron: 'https://raw.githubusercontent.com/electron/electron',
  manifest: 'https://updates.discord.com/distributions/app/manifests/latest',
  file: join(process.cwd(), '.djs-selfbot-v13.json'),
  // Time between two checks of `buildRestart`
  interval: 5 * 60_000,
  timeout: 10_000,
};

/**
 * Properties of a Discord build, as saved in the local file (`.djs-selfbot-v13.json`).
 * @typedef {Object} BuildData
 * @property {string} type `web` or `desktop`
 * @property {string} release_channel Release channel of the build
 * @property {number} build_number Build number
 * @property {?string} build_hash Build hash
 * @property {?string} browser_version Version of Chrome (`web` only)
 * @property {?string} version Version of the application (`desktop` only)
 * @property {?string} electron_version Version of Electron (`desktop` only)
 * @property {?string} chrome_version Version of Chromium used by Electron (`desktop` only)
 * @property {?number} native_build_number Native build number (`desktop` only)
 * @property {string} updated_at Date of the last update
 */

// Builds known by this process, loaded from the local file on first use
let builds = null;
const pending = new Map();
const watchedClients = new Set();
let watchTimer = null;

const getKey = (type, channel) => (channel === 'stable' ? type : `${type}:${channel}`);
const isVersion = value => typeof value === 'string' && /^\d+(\.\d+)+$/.test(value);
const isBuild = build => Number.isSafeInteger(build?.build_number) && build.build_number > 0;

function readFile() {
  try {
    return Object.entries(JSON.parse(readFileSync(config.file, 'utf8'))).filter(([, build]) => isBuild(build));
  } catch {
    // Missing or corrupted: it is written again by the next update
    return [];
  }
}

function save(key, build) {
  getBuilds().set(key, build);
  try {
    // Read again: another process may have updated the other builds
    const content = { ...Object.fromEntries(readFile()), [key]: build };
    const temporary = `${config.file}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(content, null, 2)}\n`);
    renameSync(temporary, config.file);
  } catch (error) {
    process.emitWarning(`Could not write ${config.file}: ${error.message}`);
  }
}

function getBuilds() {
  builds ??= new Map(readFile());
  return builds;
}

/**
 * Returns the last known build, from the memory or the local file. Never uses the network.
 * @param {string} type `web` or `desktop`
 * @param {string} [channel='stable'] Release channel
 * @returns {?BuildData}
 */
function getLocalBuild(type, channel = 'stable') {
  return getBuilds().get(getKey(type, channel)) ?? null;
}

async function get(url) {
  const { statusCode, body } = await request(url, { signal: AbortSignal.timeout(config.timeout) });
  const text = await body.text();
  if (statusCode !== 200) throw new Error('BUILD_FETCH_FAILED', `HTTP ${statusCode} on ${url}`);
  return text;
}

async function fetchChromeVersion(electronVersion) {
  const version = (await get(`${config.electron}/v${electronVersion}/DEPS`)).match(
    /'chromium_version':\s*'([\d.]+)'/,
  )?.[1];
  return isVersion(version) ? version : null;
}

async function fetchNativeBuildNumber(version, channel) {
  const url = `${config.manifest}?channel=${channel}&platform=win&arch=x64&install_id=${randomUUID()}`;
  const manifest = JSON.parse(await get(url));
  const isSameVersion = manifest.full?.host_version?.join('.') === version;
  return isSameVersion && Number.isSafeInteger(manifest.metadata_version) ? manifest.metadata_version : null;
}

async function fetchBuild(type, channel) {
  const data = JSON.parse(await get(`${config.api}/${API_TYPES[type]}?channel=${encodeURIComponent(channel)}`));
  const { client, browser } = data;
  if (!isBuild(client) || client.release_channel !== channel) {
    throw new Error('BUILD_FETCH_FAILED', data.message ?? 'unexpected response');
  }

  const build = {
    type,
    release_channel: channel,
    build_number: client.build_number,
    build_hash: client.build_hash ?? null,
  };

  if (type === 'web') {
    build.browser_version = browser?.type === 'Chrome' && isVersion(browser.version) ? browser.version : null;
  } else {
    const known = getLocalBuild(type, channel);
    build.version = isVersion(client.version) ? client.version : null;
    build.electron_version = isVersion(client.electron_version) ? client.electron_version : null;
    // Not given by the API, only fetched when the version changes
    const isSameElectron = known?.chrome_version && known.electron_version === build.electron_version;
    const isSameVersion = known?.native_build_number && known.version === build.version;
    [build.chrome_version, build.native_build_number] = await Promise.all([
      isSameElectron
        ? known.chrome_version
        : build.electron_version && fetchChromeVersion(build.electron_version).catch(() => null),
      isSameVersion
        ? known.native_build_number
        : build.version && fetchNativeBuildNumber(build.version, channel).catch(() => null),
    ]);

    // Chromium not found: keep the previous application version, the next check tries again
    if (!build.chrome_version && known?.chrome_version) {
      const { version, electron_version, chrome_version, native_build_number } = known;
      Object.assign(build, { version, electron_version, chrome_version, native_build_number });
    }
  }

  build.updated_at = new Date().toISOString();
  return build;
}

/**
 * Fetches a build, saves it in the local file and restarts the outdated clients using `buildRestart`.
 * @param {string} type `web` or `desktop`
 * @param {string} [channel='stable'] Release channel
 * @param {number} [maxAge=0] Reuse the local build when it is not older than this, in milliseconds
 * @returns {Promise<BuildData>}
 * @private
 */
function refresh(type, channel = 'stable', maxAge = 0) {
  const known = getLocalBuild(type, channel);
  if (known && Math.abs(Date.now() - Date.parse(known.updated_at)) < maxAge) return Promise.resolve(known);

  const key = getKey(type, channel);
  let promise = pending.get(key);
  if (!promise) {
    promise = fetchBuild(type, channel)
      .then(build => {
        save(key, build);
        for (const client of watchedClients) client._restartIfOutdated();
        return build;
      })
      .finally(() => pending.delete(key));
    pending.set(key, promise);
  }
  return promise;
}

/**
 * Fetches the latest build number of Discord and saves it, with the other properties, in the local file
 * (`.djs-selfbot-v13.json` in the working directory). The clients created afterwards use it.
 * @param {string} type `web` or `desktop`
 * @returns {Promise<number>}
 * @example
 * const Discord = require('djs-selfbot-v13');
 * console.log(await Discord.getBuildNumber('desktop'));
 */
async function getBuildNumber(type) {
  if (!Object.hasOwn(API_TYPES, type)) throw new TypeError('INVALID_TYPE', 'type', "'web' or 'desktop'");
  return (await refresh(type)).build_number;
}

function checkBuilds() {
  const targets = new Map();
  for (const client of watchedClients) {
    const target = client._getBuildTarget();
    targets.set(getKey(...target), target);
  }
  // A failed check is retried by the next one
  for (const target of targets.values()) refresh(...target).catch(() => {});
}

/**
 * Starts checking for new builds for a client. All the clients share the same checks.
 * @param {Client} client The client to restart
 * @private
 */
function watch(client) {
  watchedClients.add(client);
  watchTimer ??= setInterval(checkBuilds, config.interval).unref();
}

/**
 * Stops checking for new builds for a client.
 * @param {Client} client The client
 * @private
 */
function unwatch(client) {
  watchedClients.delete(client);
  if (!watchedClients.size) {
    clearInterval(watchTimer);
    watchTimer = null;
  }
}

module.exports = { config, getBuildNumber, getLocalBuild, refresh, unwatch, watch };
