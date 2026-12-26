'use strict';

const { randomUUID } = require('node:crypto');
const { getLocalBuild, refresh } = require('./BuildProperties');
const { UserAgent } = require('./Constants');
const { APPLICATIONS, BROWSERS, resolveDevice } = require('./DeviceProfiles');

// Used until a more recent build is saved in the local file
const FALLBACK_WS_PROPERTIES = {
  os: 'Windows',
  browser: 'Discord Client',
  release_channel: 'stable',
  client_version: '1.0.9236',
  os_version: '10.0.19045',
  os_arch: 'x64',
  app_arch: 'x64',
  system_locale: 'en-US',
  has_client_mods: false,
  browser_user_agent: UserAgent,
  browser_version: '37.6.0',
  os_sdk_version: '19045',
  client_build_number: 698_700,
  native_build_number: 81_687,
  client_event_source: null,
  client_app_state: 'focused',
};

// Properties only sent by the Discord application, never by a browser
const DESKTOP_ONLY_PROPERTIES = ['client_version', 'os_arch', 'app_arch', 'os_sdk_version', 'native_build_number'];

// Desktop properties put aside while a browser is used
const kDesktopProperties = Symbol('desktopProperties');

/**
 * Returns the type of build (`web` or `desktop`) used by a device.
 * @param {string} device Name of the device
 * @returns {string}
 * @private
 */
function getBuildType(device) {
  return Object.hasOwn(BROWSERS, resolveDevice(device)) ? 'web' : 'desktop';
}

// The local file may be older than the package
function getUsableBuild(type, channel) {
  const build = getLocalBuild(type, channel);
  return build && build.build_number >= FALLBACK_WS_PROPERTIES.client_build_number ? build : null;
}

function getDesktopProperties(build) {
  const properties = {
    client_build_number: build?.build_number ?? FALLBACK_WS_PROPERTIES.client_build_number,
    client_version: FALLBACK_WS_PROPERTIES.client_version,
    native_build_number: FALLBACK_WS_PROPERTIES.native_build_number,
    browser_user_agent: FALLBACK_WS_PROPERTIES.browser_user_agent,
    browser_version: FALLBACK_WS_PROPERTIES.browser_version,
  };
  // All or nothing: the versions in the User-Agent must belong to the same application
  if (build?.version && build.electron_version && build.chrome_version) {
    properties.client_version = build.version;
    properties.native_build_number = build.native_build_number;
    properties.browser_user_agent = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/${build.version} Chrome/${build.chrome_version} Electron/${build.electron_version} Safari/537.36`;
    properties.browser_version = build.electron_version;
  }
  return properties;
}

function applyCached(properties, releaseChannel = properties.release_channel ?? 'stable') {
  Object.assign(properties, getDesktopProperties(getUsableBuild('desktop', releaseChannel)));
}

function createRuntimeProperties(baseProperties = {}) {
  const properties = {
    ...baseProperties,
    client_launch_id: randomUUID(),
    launch_signature: randomUUID(),
    client_heartbeat_session_id: randomUUID(),
  };

  applyCached(properties, properties.release_channel);
  return properties;
}

/**
 * Fetches the latest desktop properties and saves them in the local file.
 * @param {string} [releaseChannel='stable'] Release channel
 * @returns {Promise<Object>}
 * @private
 */
async function fetchLatest(releaseChannel = 'stable') {
  return getDesktopProperties(await refresh('desktop', releaseChannel));
}

function awaitLatest(releaseChannel = 'stable') {
  return fetchLatest(releaseChannel).catch(() => null);
}

function applyBrowser(options, browser, releaseChannel) {
  const { ws, http } = options;
  const build = getUsableBuild('web', releaseChannel);
  const profile = BROWSERS[browser](build?.browser_version);

  options[kDesktopProperties] ??= { ...ws.properties };

  // Same keys, in the same order, as the web client
  const properties = {
    os: profile.os,
    browser: profile.browser,
    device: '',
    system_locale: ws.properties.system_locale,
    has_client_mods: false,
    browser_user_agent: profile.userAgent,
    browser_version: profile.browserVersion,
    os_version: profile.osVersion,
    referrer: '',
    referring_domain: '',
    referrer_current: '',
    referring_domain_current: '',
  };
  for (const [key, value] of Object.entries(ws.properties)) {
    if (!(key in properties) && !DESKTOP_ONLY_PROPERTIES.includes(key)) properties[key] = value;
  }
  properties.client_build_number = build?.build_number ?? FALLBACK_WS_PROPERTIES.client_build_number;

  ws.properties = properties;
  http.headers['User-Agent'] = profile.userAgent;
}

function applyApplication(options, application, releaseChannel) {
  const { ws, http } = options;

  // Leaving a browser: bring the desktop properties back
  if (options[kDesktopProperties]) {
    ws.properties = options[kDesktopProperties];
    delete options[kDesktopProperties];
  }

  const { properties } = ws;
  applyCached(properties, releaseChannel);
  Object.assign(properties, APPLICATIONS[application]);
  if (application === 'desktop') {
    delete properties.device;
  } else {
    properties.device = properties.browser;
  }
  http.headers['User-Agent'] = properties.browser_user_agent;
}

/**
 * Updates the client properties and the User-Agent according to `options.device` and the last known build.
 * @param {ClientOptions} options Options of the client
 * @private
 */
function applyToClientOptions(options) {
  const device = resolveDevice(options.device ?? 'desktop');
  const releaseChannel = options.ws.properties.release_channel ?? 'stable';

  if (Object.hasOwn(BROWSERS, device)) applyBrowser(options, device, releaseChannel);
  else applyApplication(options, device, releaseChannel);

  options.ws.properties.client_launch_id = randomUUID();
  options.ws.properties.launch_signature = randomUUID();
  options.ws.properties.client_heartbeat_session_id = randomUUID();
}

function isNewerVersion(version, current) {
  return version.localeCompare(current, 'en', { numeric: true }) > 0;
}

/**
 * Whether a more recent build than the one used by the client is known.
 * @param {ClientOptions} options Options of the client
 * @returns {boolean}
 * @private
 */
function isOutdated(options) {
  const { properties } = options.ws;
  const type = getBuildType(options.device);
  const build = getUsableBuild(type, properties.release_channel ?? 'stable');
  if (!build) return false;
  if (build.build_number > properties.client_build_number) return true;
  return type === 'desktop' && isNewerVersion(getDesktopProperties(build).client_version, properties.client_version);
}

/**
 * Headers sent when opening a WebSocket, matching the ones of the REST requests.
 * @param {ClientOptions} options Options of the client
 * @returns {Object}
 * @private
 */
function getWebSocketHeaders(options) {
  return {
    Origin: 'https://discord.com',
    'User-Agent': options.http.headers['User-Agent'] ?? UserAgent,
  };
}

module.exports = {
  FALLBACK_WS_PROPERTIES,
  applyCached,
  applyToClientOptions,
  awaitLatest,
  createRuntimeProperties,
  ensureFetched: awaitLatest,
  fetchLatest,
  getBuildType,
  getLocalBuild,
  getWebSocketHeaders,
  isOutdated,
};
