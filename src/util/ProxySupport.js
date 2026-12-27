'use strict';

/**
 * Support proxy pour le client : construit un agent WebSocket (gateway) et un
 * dispatcher undici (REST) à partir d'une URL de proxy.
 *
 * Schémas acceptés :
 *   - http://  / https://           (via https-proxy-agent + undici ProxyAgent)
 *   - socks:// / socks4:// / socks5://  (via socks-proxy-agent + socks pour le REST)
 *
 * Formats bruts tolérés dans proxies.txt :
 *   - host:port
 *   - host:port:user:pass        -> http://user:pass@host:port
 *   - schéma://user:pass@host:port
 */

const { Agent, ProxyAgent, buildConnector } = require('undici');
const { ciphers } = require('./Constants');

/**
 * Normalise une entrée proxy brute en URL exploitable.
 * @param {string} raw Proxy, as an URL or `host:port:user:password`
 * @returns {?string}
 */
function normalizeProxyUrl(raw) {
  if (raw == null) return null;
  let value = String(raw).trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    const parts = value.split(':');
    if (parts.length === 4) value = `http://${parts[2]}:${parts[3]}@${parts[0]}:${parts[1]}`;
    else value = `http://${value}`;
  }
  return value;
}

function isSocks(url) {
  return /^socks/i.test(url);
}

/**
 * Agent http(s) pour la WebSocket `ws` (option `agent`).
 * @param {string} proxyUrl URL of the proxy
 * @returns {?Agent}
 */
function createWebSocketAgent(proxyUrl) {
  const url = normalizeProxyUrl(proxyUrl);
  if (!url) return null;
  if (isSocks(url)) {
    const { SocksProxyAgent } = require('socks-proxy-agent');
    return new SocksProxyAgent(url);
  }
  const { HttpsProxyAgent } = require('https-proxy-agent');
  return new HttpsProxyAgent(url);
}

/**
 * Dispatcher undici pour le REST (option `dispatcher` de fetch).
 * @param {string} proxyUrl URL of the proxy
 * @returns {?Dispatcher}
 */
function createRestDispatcher(proxyUrl) {
  const url = normalizeProxyUrl(proxyUrl);
  if (!url) return null;

  if (isSocks(url)) {
    const { SocksClient } = require('socks');
    const u = new URL(url);
    const type = /socks4/i.test(u.protocol) ? 4 : 5;
    const tlsConnector = buildConnector({ ciphers: ciphers.join(':') });
    return new Agent({
      connect(opts, callback) {
        SocksClient.createConnection({
          proxy: {
            host: u.hostname,
            port: Number(u.port) || 1080,
            type,
            userId: u.username ? decodeURIComponent(u.username) : undefined,
            password: u.password ? decodeURIComponent(u.password) : undefined,
          },
          command: 'connect',
          destination: { host: opts.hostname, port: Number(opts.port) || 443 },
        })
          .then(({ socket }) => tlsConnector({ ...opts, httpSocket: socket }, callback))
          .catch(error => callback(error, null));
      },
    });
  }

  return new ProxyAgent({ uri: url, ciphers: ciphers.join(':') });
}

module.exports = { normalizeProxyUrl, isSocks, createWebSocketAgent, createRestDispatcher };
