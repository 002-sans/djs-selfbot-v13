'use strict';

const { TypeError } = require('../errors');

const WINDOWS_PLATFORM = 'Windows NT 10.0; Win64; x64';

// Browser versions live here only: bump them to follow new releases.
const CHROME_MAJOR = 160;
const BRAVE_CHROMIUM_MAJOR = 159;
const EDGE_MAJOR = 159;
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

function createChromiumProfile({ major, brand, brandVersion, browser = 'Chrome', suffix = '', version, headers }) {
  return {
    userAgent: `Mozilla/5.0 (${WINDOWS_PLATFORM}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36${suffix}`,
    properties: {
      os: 'Windows',
      browser,
      browser_version: version ?? `${major}.0.0.0`,
      os_version: '10',
    },
    headers: {
      'sec-ch-ua': createBrandList(major, brand, brandVersion),
      ...headers,
    },
  };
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
 * Headers and client properties of each supported browser.
 * `properties.browser` follows Discord's own detection: Brave and Edge are reported as `Chrome`.
 * @type {Object<string, Object>}
 * @private
 */
const BROWSER_PROFILES = {
  chrome: createChromiumProfile({ major: CHROME_MAJOR, brand: 'Google Chrome' }),
  // Brave has no token of its own in its User-Agent, only in `sec-ch-ua`
  brave: createChromiumProfile({ major: BRAVE_CHROMIUM_MAJOR, brand: 'Brave', headers: { 'sec-gpc': '1' } }),
  edge: createChromiumProfile({
    major: EDGE_MAJOR,
    brand: 'Microsoft Edge',
    suffix: ` Edg/${EDGE_MAJOR}.0.0.0`,
  }),
  opera: createChromiumProfile({
    major: OPERA_CHROMIUM_MAJOR,
    brand: 'Opera',
    brandVersion: OPERA_MAJOR,
    browser: 'Opera',
    suffix: ` OPR/${OPERA_MAJOR}.0.0.0`,
    version: `${OPERA_MAJOR}.0.0.0`,
  }),
  firefox: {
    userAgent: `Mozilla/5.0 (${WINDOWS_PLATFORM}; rv:${FIREFOX_VERSION}) Gecko/20100101 Firefox/${FIREFOX_VERSION}`,
    properties: {
      os: 'Windows',
      browser: 'Firefox',
      browser_version: FIREFOX_VERSION,
      os_version: '10',
    },
    headers: NO_CHROMIUM_HEADERS,
  },
  safari: {
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${SAFARI_VERSION} Safari/605.1.15`,
    properties: {
      os: 'Mac OS X',
      browser: 'Safari',
      browser_version: SAFARI_VERSION,
      os_version: '10.15.7',
    },
    headers: NO_CHROMIUM_HEADERS,
  },
  // Discord application: keeps the desktop User-Agent and properties
  desktop: { desktop: true, headers: {} },
};

const BROWSER_ALIASES = {
  app: 'desktop',
  application: 'desktop',
};

/**
 * Resolves a browser name (case-insensitive) to the key of its profile.
 * @param {string} browser Name of the browser
 * @returns {string}
 * @private
 */
function resolveBrowser(browser) {
  const name = typeof browser === 'string' ? browser.trim().toLowerCase() : '';
  const key = Object.hasOwn(BROWSER_ALIASES, name) ? BROWSER_ALIASES[name] : name;
  if (!Object.hasOwn(BROWSER_PROFILES, key)) {
    throw new TypeError('CLIENT_INVALID_OPTION', 'browser', `one of: ${Object.keys(BROWSER_PROFILES).join(', ')}`);
  }
  return key;
}

/**
 * Returns the profile of a browser, or null when no browser was chosen.
 * @param {?string} browser Name of the browser
 * @returns {?Object}
 * @private
 */
function getBrowserProfile(browser) {
  return browser === null || browser === undefined ? null : BROWSER_PROFILES[resolveBrowser(browser)];
}

module.exports = { BROWSER_PROFILES, createBrandList, getBrowserProfile, resolveBrowser };
