'use strict';

/**
 * Vérifie le support proxy (sans réseau) :
 *  - normalisation des formats proxies.txt
 *  - construction des agents WS (http/https/socks)
 *  - construction des dispatchers REST undici (http/https/socks)
 *  - présence de l'option `proxy` dans les options par défaut du client
 *
 * Usage : node scripts/verify-proxy.js   (ou npm run verify:proxy)
 */

const assert = require('node:assert');
const P = require('../src/util/ProxySupport');
const { Client } = require('../src');

let passed = 0;
function ok(label) {
  passed++;
  console.log(`\u2713 ${label}`);
}

// Normalisation
assert.strictEqual(P.normalizeProxyUrl('1.2.3.4:8080'), 'http://1.2.3.4:8080');
assert.strictEqual(P.normalizeProxyUrl('1.2.3.4:8080:user:pass'), 'http://user:pass@1.2.3.4:8080');
assert.strictEqual(P.normalizeProxyUrl('socks5://h:1080'), 'socks5://h:1080');
assert.strictEqual(P.normalizeProxyUrl('   '), null);
assert.strictEqual(P.normalizeProxyUrl(null), null);
ok('normalizeProxyUrl');

assert.strictEqual(P.isSocks('socks5://x'), true);
assert.strictEqual(P.isSocks('http://x'), false);
ok('isSocks');

// Agents WebSocket
assert.strictEqual(P.createWebSocketAgent('http://1.2.3.4:8080').constructor.name, 'HttpsProxyAgent');
assert.strictEqual(P.createWebSocketAgent('socks5://1.2.3.4:1080').constructor.name, 'SocksProxyAgent');
assert.strictEqual(P.createWebSocketAgent(''), null);
ok('createWebSocketAgent (http + socks)');

// Dispatchers REST
assert.strictEqual(P.createRestDispatcher('http://1.2.3.4:8080').constructor.name, 'ProxyAgent');
assert.ok(P.createRestDispatcher('socks5://1.2.3.4:1080')); // undici Agent custom
assert.strictEqual(P.createRestDispatcher(''), null);
ok('createRestDispatcher (http + socks)');

// Option proxy prise en compte par le client
const client = new Client({ proxy: 'http://1.2.3.4:8080' });
assert.strictEqual(client.options.proxy, 'http://1.2.3.4:8080');
ok('ClientOptions.proxy');

console.log(`\n${passed} tests OK`);
