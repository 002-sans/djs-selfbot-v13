'use strict';

const { TypeError } = require('../errors');

const WINDOWS_PLATFORM = 'Windows NT 10.0; Win64; x64';

// Browser versions live here only: bump them to follow new releases.
// Chrome also follows the local build properties when they are more recent.
const CHROME_MAJOR = 160;
const OPERA_MAJOR = 142;
const OPERA_CHROMIUM_MAJOR = 159;
const FIREFOX_VERSION = '162.0';
const SAFARI_VERSION = '27.2';

/**
 * Builds the `sec-ch-ua` header the way Chromium does.
 * @param {number} major Chromium major version
 * @param {string} [brand] Brand of the browser (none for Electron)
 * @param {number} [brandVersion=major] Major version of the brand
 * @returns {string}
 * @see {@link https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/embedder_support/user_agent_utils.cc}
 * @private
 */
function createBrandList(major, brand, brandVersion = major) {
  const chars = [' ', '(', ':', '-', '.', '/', ')', ';', '=', '?', '_'];
  const versions = ['8', '99', '24'];
  const list = [
    [`Not${chars[major % chars.length]}A${chars[(major + 1) % chars.length]}Brand`, versions[major % versions.length]],
    ['Chromium', major],
  ];
  if (brand) list.push([brand, brandVersion]);

  const orders = brand
    ? [
        [0, 1, 2],
        [0, 2, 1],
        [1, 0, 2],
        [1, 2, 0],
        [2, 0, 1],
        [2, 1, 0],
      ]
    : [
        [0, 1],
        [1, 0],
      ];
  const order = orders[major % orders.length];
  const shuffled = [];
  list.forEach(([name, version], i) => {
    shuffled[order[i]] = `"${name}";v="${version}"`;
  });
  return shuffled.join(', ');
}

// Firefox and Safari do not send client hints, and the default `priority` is Chromium's.
// `undefined` removes the default header.
const NO_CHROMIUM_HEADERS = {
  priority: undefined,
  'sec-ch-ua': undefined,
  'sec-ch-ua-mobile': undefined,
  'sec-ch-ua-platform': undefined,
};

/**
 * Returns the headers that depend on the browser, so that they always match the User-Agent.
 * @param {string} userAgent User-Agent of the request
 * @returns {Object}
 * @private
 */
function getBrowserHeaders(userAgent) {
  const major = Number(userAgent?.match(/ Chrome\/(\d+)/)?.[1]);
  if (!major) return NO_CHROMIUM_HEADERS;
  if (userAgent.includes(' Electron/')) return { 'sec-ch-ua': createBrandList(major) };
  const opera = userAgent.match(/ OPR\/(\d+)/)?.[1];
  return {
    'sec-ch-ua': opera ? createBrandList(major, 'Opera', opera) : createBrandList(major, 'Google Chrome'),
  };
}

/**
 * Browsers: User-Agent and client properties of the web client.
 * @type {Object<string, Function>}
 * @private
 */
const BROWSERS = {
  chrome: chromeVersion => {
    const major = Math.max(CHROME_MAJOR, parseInt(chromeVersion) || 0);
    return {
      userAgent: `Mozilla/5.0 (${WINDOWS_PLATFORM}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`,
      os: 'Windows',
      osVersion: '10',
      browser: 'Chrome',
      browserVersion: `${major}.0.0.0`,
    };
  },
  firefox: () => ({
    userAgent: `Mozilla/5.0 (${WINDOWS_PLATFORM}; rv:${FIREFOX_VERSION}) Gecko/20100101 Firefox/${FIREFOX_VERSION}`,
    os: 'Windows',
    osVersion: '10',
    browser: 'Firefox',
    browserVersion: FIREFOX_VERSION,
  }),
  safari: () => ({
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${SAFARI_VERSION} Safari/605.1.15`,
    os: 'Mac OS X',
    osVersion: '10.15.7',
    browser: 'Safari',
    browserVersion: SAFARI_VERSION,
  }),
  opera: () => ({
    userAgent: `Mozilla/5.0 (${WINDOWS_PLATFORM}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${OPERA_CHROMIUM_MAJOR}.0.0.0 Safari/537.36 OPR/${OPERA_MAJOR}.0.0.0`,
    os: 'Windows',
    osVersion: '10',
    browser: 'Opera',
    browserVersion: `${OPERA_MAJOR}.0.0.0`,
  }),
};

/**
 * Applications: client properties only, the User-Agent stays the one of the desktop application.
 * @type {Object<string, Object>}
 * @private
 */
const APPLICATIONS = {
  desktop: { os: 'Windows', browser: 'Discord Client' },
  mobile: { os: 'Android', browser: 'Discord Android' },
  android: { os: 'Android', browser: 'Discord Android' },
  iphone: { os: 'iOS', browser: 'Discord iOS' },
  ios: { os: 'iOS', browser: 'Discord iOS' },
  ps5: { os: 'Windows', browser: 'Discord Embedded' },
  xbox: { os: 'Windows', browser: 'Discord Embedded' },
  vr: { os: 'Android', browser: 'Discord VR' },
};

const ALIASES = { app: 'desktop', application: 'desktop', web: 'chrome' };

/**
 * Resolves the name of a device (case-insensitive).
 * @param {string} device Name of the device
 * @returns {string}
 * @private
 */
function resolveDevice(device) {
  const name = typeof device === 'string' ? device.trim().toLowerCase() : '';
  const key = Object.hasOwn(ALIASES, name) ? ALIASES[name] : name;
  if (!Object.hasOwn(BROWSERS, key) && !Object.hasOwn(APPLICATIONS, key)) {
    const names = [...Object.keys(BROWSERS), ...Object.keys(APPLICATIONS)].join(', ');
    throw new TypeError('CLIENT_INVALID_OPTION', 'device', `one of: ${names}`);
  }
  return key;
}

module.exports = { APPLICATIONS, BROWSERS, createBrandList, getBrowserHeaders, resolveDevice };
