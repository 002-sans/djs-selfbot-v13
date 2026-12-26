'use strict';

const { randomUUID } = require('node:crypto');
const { request } = require('undici');
const { getBrowserProfile } = require('./BrowserProfiles');
const { UserAgent } = require('./Constants');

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

const RELEASE_CHANNEL_HOSTS = {
  stable: 'discord.com',
  ptb: 'ptb.discord.com',
  canary: 'canary.discord.com',
  development: 'canary.discord.com',
};

let cachedProperties = null;
let fetchPromise = null;

function getReleaseHost(releaseChannel = 'stable') {
  return RELEASE_CHANNEL_HOSTS[releaseChannel] ?? RELEASE_CHANNEL_HOSTS.stable;
}

function patchDesktopUserAgent(userAgent, clientVersion) {
  return userAgent.replace(/discord\/[\d.]+/i, `discord/${clientVersion}`);
}

function hostVersionToClientVersion(hostVersion) {
  if (!Array.isArray(hostVersion) || hostVersion.length < 3) return null;
  return `${hostVersion[0]}.${hostVersion[1]}.${hostVersion[2]}`;
}

async function fetchClientBuildNumber(releaseChannel = 'stable') {
  try {
    const host = getReleaseHost(releaseChannel);
    const response = await request(`https://${host}/app`, {
      headers: { 'User-Agent': UserAgent },
    });
    const html = await response.body.text();

    const scriptMatches = [
      ...html.matchAll(/\/assets\/web\.([a-f0-9]+)\.js/g),
      ...html.matchAll(/<script[^>]*src="([^"]+)"/g),
    ].map(match => match[1] || match[0]);

    const prioritizedScripts = Array.from(new Set(scriptMatches));

    for (const script of prioritizedScripts) {
      const scriptUrl = script.startsWith('http')
        ? script
        : `https://${host}${script.startsWith('/') ? '' : '/'}${script}`;

      try {
        const assetResponse = await request(scriptUrl, {
          headers: { 'User-Agent': UserAgent },
        });
        const source = await assetResponse.body.text();
        const match =
          source.match(/buildNumber["\s:]+["\s]*(\d{5,7})/i) ||
          source.match(/Build Number: (\d+)/i) ||
          source.match(/build_number["\s:]+["\s]*(\d{5,7})/i) ||
          source.match(/client_build_number["\s:]+["\s]*(\d{5,7})/i);

        if (match) return Number(match[1]);
      } catch {
        continue;
      }
    }
  } catch {
    // Ignore network errors and fallback
  }

  return FALLBACK_WS_PROPERTIES.client_build_number;
}

async function fetchDesktopManifest(releaseChannel = 'stable') {
  const installId = randomUUID();
  const response = await request(
    `https://updates.discord.com/distributions/app/manifests/latest?channel=${releaseChannel}&platform=win&arch=x64&install_id=${installId}`,
    {
      headers: {
        'User-Agent': `Discord/${FALLBACK_WS_PROPERTIES.client_version}`,
      },
    },
  );

  const manifest = JSON.parse(await response.body.text());
  const clientVersion = hostVersionToClientVersion(manifest.full?.host_version);

  if (!clientVersion) throw new Error('CLIENT_VERSION_NOT_FOUND');

  return {
    client_version: clientVersion,
    native_build_number:
      typeof manifest.metadata_version === 'number' ? manifest.metadata_version : null,
  };
}

async function fetchLatest(releaseChannel = 'stable') {
  const [clientBuildNumber, desktopManifest] = await Promise.all([
    fetchClientBuildNumber(releaseChannel),
    fetchDesktopManifest(releaseChannel),
  ]);

  return {
    client_build_number: clientBuildNumber,
    client_version: desktopManifest.client_version,
    native_build_number: desktopManifest.native_build_number,
    browser_user_agent: patchDesktopUserAgent(UserAgent, desktopManifest.client_version),
  };
}

function applyCached(properties, releaseChannel = properties.release_channel ?? 'stable') {
  const latest = cachedProperties ?? FALLBACK_WS_PROPERTIES;

  // Build number volontairement fixe : jamais remplacé par la valeur récupérée en ligne
  properties.client_build_number = FALLBACK_WS_PROPERTIES.client_build_number;
  properties.client_version = latest.client_version ?? FALLBACK_WS_PROPERTIES.client_version;
  properties.native_build_number = latest.native_build_number ?? FALLBACK_WS_PROPERTIES.native_build_number;

  if (latest.browser_user_agent) {
    properties.browser_user_agent = latest.browser_user_agent;
    const browserVersion = latest.browser_user_agent.match(/Chrome\/([\d.]+)/)?.[1];
    if (browserVersion) properties.browser_version = browserVersion;
  }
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

function ensureFetched(releaseChannel = 'stable') {
  fetchPromise ??= fetchLatest(releaseChannel)
    .then(properties => {
      cachedProperties = properties;
      return properties;
    })
    .catch(() => null);

  return fetchPromise;
}

async function awaitLatest(releaseChannel = 'stable') {
  if (cachedProperties) return cachedProperties;

  await ensureFetched(releaseChannel);
  if (cachedProperties) return cachedProperties;

  try {
    const properties = await fetchLatest(releaseChannel);
    cachedProperties = properties;
    return properties;
  } catch {
    return null;
  }
}

const SPOOF_DEVICES = {
  web: { os: 'Other', browser: 'Discord Web' },
  mobile: { os: 'Android', browser: 'Discord Android' },
  android: { os: 'Android', browser: 'Discord Android' },
  iphone: { os: 'iOS', browser: 'Discord iOS' },
  ios: { os: 'iOS', browser: 'Discord iOS' },
  desktop: { os: 'Linux', browser: 'Discord Client' },
  ps5: { os: 'Windows', browser: 'Discord Embedded', device: 'Discord Embedded' },
  xbox: { os: 'Windows', browser: 'Discord Embedded', device: 'Discord Embedded' },
  vr: { os: 'Android', browser: 'Discord VR', device: 'Discord VR' },
};

// Properties only sent by the Discord application, never by a browser
const DESKTOP_ONLY_PROPERTIES = ['client_version', 'os_arch', 'app_arch', 'os_sdk_version', 'native_build_number'];

// Desktop properties put aside while a browser profile is active
const kDesktopProperties = Symbol('desktopProperties');

function applyBrowserProfile(options, profile) {
  const { ws, http } = options;

  if (profile.desktop) {
    Object.assign(ws.properties, {
      os: 'Windows',
      browser: 'Discord Client',
      os_version: FALLBACK_WS_PROPERTIES.os_version,
      browser_version: ws.properties.browser_user_agent.match(/Electron\/([\d.]+)/)[1],
    });
    delete ws.properties.device;
    http.headers['User-Agent'] = ws.properties.browser_user_agent;
    return;
  }

  options[kDesktopProperties] ??= { ...ws.properties };

  // Same keys, in the same order, as the web client
  const properties = {
    os: profile.properties.os,
    browser: profile.properties.browser,
    device: '',
    system_locale: ws.properties.system_locale,
    has_client_mods: false,
    browser_user_agent: profile.userAgent,
    browser_version: profile.properties.browser_version,
    os_version: profile.properties.os_version,
    referrer: '',
    referring_domain: '',
    referrer_current: '',
    referring_domain_current: '',
  };
  for (const [key, value] of Object.entries(ws.properties)) {
    if (!(key in properties) && !DESKTOP_ONLY_PROPERTIES.includes(key)) properties[key] = value;
  }

  ws.properties = properties;
  http.headers['User-Agent'] = profile.userAgent;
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

function applyToClientOptions(options) {
  const profile = getBrowserProfile(options.browser);

  // Leaving a browser profile: bring the desktop properties back
  if (options[kDesktopProperties] && (!profile || profile.desktop)) {
    options.ws.properties = options[kDesktopProperties];
    delete options[kDesktopProperties];
  }

  const releaseChannel = options.ws?.properties?.release_channel ?? 'stable';

  if (options.ws?.properties) {
    applyCached(options.ws.properties, releaseChannel);

    options.ws.properties.client_launch_id = randomUUID();
    options.ws.properties.launch_signature = randomUUID();
    options.ws.properties.client_heartbeat_session_id = randomUUID();

    const deviceKey = typeof options.device === 'string' ? options.device.toLowerCase() : 'desktop';
    const info = SPOOF_DEVICES[deviceKey] ?? SPOOF_DEVICES.desktop;

    options.ws.properties.os = info.os;
    options.ws.properties.browser = info.browser;
    options.ws.properties.device = info.device ?? info.browser;
  }

  const clientVersion = options.ws?.properties?.client_version ?? FALLBACK_WS_PROPERTIES.client_version;
  const browserUserAgent = options.ws?.properties?.browser_user_agent ?? patchDesktopUserAgent(UserAgent, clientVersion);

  if (options.http?.headers) {
    options.http.headers['User-Agent'] = browserUserAgent;
  }

  if (profile) applyBrowserProfile(options, profile);
}

module.exports = {
  FALLBACK_WS_PROPERTIES,
  applyCached,
  applyToClientOptions,
  awaitLatest,
  createRuntimeProperties,
  ensureFetched,
  fetchLatest,
  getWebSocketHeaders,
};
