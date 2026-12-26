'use strict';

/* `device` option and client.login(token, device) checks against a local gateway (no external network): node scripts/verify-browsers.js */
const assert = require('node:assert');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const zlib = require('node:zlib');
const { Response } = require('undici');
const { WebSocketServer } = require('ws');
const root = process.argv[2] ?? join(__dirname, '..');
const { Client } = require(join(root, 'src', 'index.js'));
const VoiceWebSocket = require(join(root, 'src/client/voice/networking/VoiceWebSocket.js'));
const { createBrandList } = require(join(root, 'src/util/DeviceProfiles.js'));
// Bundled properties only: the local file is ignored
require(join(root, 'src/util/BuildProperties.js')).config.file = join(tmpdir(), `djs-missing-${process.pid}.json`);
const { UserAgent } = require(join(root, 'src/util/Constants.js'));

const TIMEOUT = 10_000;
const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
const waiting = new Map();

server.on('connection', (socket, request) => {
  const deflate = zlib.createDeflate();
  deflate.on('data', chunk => socket.send(chunk));
  deflate.write(JSON.stringify({ op: 10, d: { heartbeat_interval: 45_000 } }));
  deflate.flush(zlib.constants.Z_SYNC_FLUSH);
  socket.on('message', data => {
    const packet = JSON.parse(data);
    if (packet.op === 2) waiting.get(packet.d.token)?.({ handshake: request.headers, identify: packet.d });
  });
});

let count = 0;
function createClient(options) {
  const client = new Client(options);
  client.requests = [];
  client.rest.fetch = (url, { headers }) => {
    client.requests.push(headers);
    const body = JSON.stringify({ url: `ws://127.0.0.1:${server.address().port}` });
    return Promise.resolve(new Response(body, { headers: { 'content-type': 'application/json' } }));
  };
  return client;
}

// Goes through the real login() and returns what was sent on both sides
async function login(browser, options, client = createClient(options)) {
  const token = `token${count++}`;
  let timer;
  const captured = new Promise((resolve, reject) => {
    waiting.set(token, resolve);
    timer = setTimeout(() => reject(new Error(`No IDENTIFY for ${browser}`)), TIMEOUT);
  });
  const args = browser === undefined ? [token] : [token, browser];
  client.login(...args).catch(() => {});
  try {
    const { handshake, identify } = await captured;
    const rest = client.requests.at(-1);
    const superProperties = JSON.parse(Buffer.from(rest['x-super-properties'], 'base64').toString());
    return { client, handshake, identify, rest, superProperties };
  } finally {
    clearTimeout(timer);
    client.destroy();
  }
}

function assertSameUserAgent({ handshake, identify, rest, superProperties }) {
  const ua = rest['User-Agent'];
  assert.strictEqual(handshake['user-agent'], ua);
  assert.strictEqual(handshake.origin, 'https://discord.com');
  assert.strictEqual(identify.properties.browser_user_agent, ua);
  assert.strictEqual(superProperties.browser_user_agent, ua);
  for (const [key, value] of Object.entries(superProperties)) {
    assert.deepStrictEqual(identify.properties[key], value, key);
  }
  assert.ok(!('device' in identify), 'device option leaked in IDENTIFY');
  return ua;
}

const EXPECTED = {
  chrome: ['Chrome', 'Windows', / Chrome\/[\d.]+ Safari\/537\.36$/, 'Google Chrome'],
  opera: ['Opera', 'Windows', / OPR\/[\d.]+$/, 'Opera'],
  firefox: ['Firefox', 'Windows', / Firefox\/[\d.]+$/, null],
  safari: ['Safari', 'Mac OS X', / Version\/[\d.]+ Safari\/605\.1\.15$/, null],
  desktop: ['Discord Client', 'Windows', / Electron\/[\d.]+ Safari\/537\.36$/, 'Chromium'],
};
const DESKTOP_ONLY = ['client_version', 'native_build_number', 'os_arch', 'app_arch', 'os_sdk_version'];

const tests = {
  'sec-ch-ua matches known Chrome values': () => {
    assert.strictEqual(createBrandList(138), '"Not)A;Brand";v="8", "Chromium";v="138"');
    assert.strictEqual(
      createBrandList(131, 'Google Chrome'),
      '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    );
  },
  'every browser has its own User-Agent': async () => {
    const results = await Promise.all(Object.keys(EXPECTED).map(name => login(name)));
    assert.strictEqual(new Set(results.map(assertSameUserAgent)).size, results.length);
  },
  'no device is the desktop application': async () => {
    const result = await login();
    assert.strictEqual(assertSameUserAgent(result), UserAgent);
    assert.strictEqual(result.superProperties.os, 'Windows');
    assert.strictEqual(result.superProperties.browser, 'Discord Client');
    for (const key of DESKTOP_ONLY) assert.ok(key in result.superProperties, key);
  },
  'names are case-insensitive and have aliases': async () => {
    const [a, b, c] = await Promise.all([login('FireFox'), login('Application'), login('app')]);
    assert.match(assertSameUserAgent(a), /Firefox/);
    assert.strictEqual(assertSameUserAgent(b), UserAgent);
    assert.strictEqual(assertSameUserAgent(c), UserAgent);
  },
  'unknown browser rejects before anything is sent': async () => {
    for (const name of ['netscape', 'brave', 'edge', 'constructor', '', 42]) {
      const client = createClient();
      await assert.rejects(client.login('token', name), { code: 'CLIENT_INVALID_OPTION' });
      assert.strictEqual(client.token, null);
      assert.strictEqual(client.requests.length, 0);
      client.destroy();
    }
  },
  'browser is kept when login is called again without it, then can change': async () => {
    const client = createClient();
    await login('chrome', undefined, client);
    assert.match(assertSameUserAgent(await login(undefined, undefined, client)), /Chrome\/\d+\.0\.0\.0 Safari/);
    assert.match(assertSameUserAgent(await login('safari', undefined, client)), /Version\//);
    const desktop = await login('desktop', undefined, client);
    assert.strictEqual(assertSameUserAgent(desktop), UserAgent);
    for (const key of DESKTOP_ONLY) assert.ok(key in desktop.superProperties, key);
    assert.ok(!('referrer' in desktop.superProperties));
  },
  'clients sharing one options object do not affect each other': async () => {
    const options = { ws: { properties: {} }, http: { headers: {} } };
    const results = await Promise.all([login('chrome', options), login('firefox', options)]);
    assert.doesNotMatch(assertSameUserAgent(results[0]), /Firefox/);
    assert.match(assertSameUserAgent(results[1]), /Firefox/);
  },
  'device option is the same as the login parameter': async () => {
    const strip = ({ superProperties, rest }) => {
      const { client_launch_id, launch_signature, client_heartbeat_session_id, ...properties } = superProperties;
      assert.ok(client_launch_id && launch_signature && client_heartbeat_session_id);
      return { ...rest, 'x-super-properties': properties, Authorization: null };
    };
    for (const device of [...Object.keys(EXPECTED), 'web', 'android', 'ps5']) {
      const [a, b] = await Promise.all([login(undefined, { device }), login(device)]);
      assertSameUserAgent(a);
      assert.deepStrictEqual(strip(a), strip(b), device);
    }
  },
  'web is chrome': async () => {
    const result = await login(undefined, { device: 'web' });
    assert.strictEqual(result.superProperties.browser, 'Chrome');
  },
  'former browser option still works': () => {
    const client = createClient({ browser: 'firefox' });
    assert.strictEqual(client.options.device, 'firefox');
    client.destroy();
  },
  'device option applies before login': () => {
    const client = createClient({ device: 'firefox' });
    assert.match(client.options.http.headers['User-Agent'], /Firefox/);
    client.destroy();
    assert.throws(() => new Client({ device: 'brave' }), { code: 'CLIENT_INVALID_OPTION' });
  },
  'spoofDevice after login replaces the browser': async () => {
    const { client } = await login('firefox');
    const { ClientUser } = require(join(root, 'src', 'index.js'));
    client.presence.set = () => {};
    ClientUser.prototype.spoofDevice.call({ client }, 'mobile');
    assert.strictEqual(client.options.ws.properties.browser, 'Discord Android');
    assert.strictEqual(client.options.http.headers['User-Agent'], UserAgent);
    assert.ok('client_version' in client.options.ws.properties);
  },
  'voice WebSocket uses the same User-Agent': async () => {
    const { client } = await login('firefox');
    const WebSocket = require(join(root, 'src/WebSocket.js'));
    const { create } = WebSocket;
    let headers;
    WebSocket.create = (url, query, options) => ({ headers: ({ headers } = options), url });
    try {
      new VoiceWebSocket({ client, authentication: { endpoint: 'localhost' }, on() {}, once() {} }).connect();
    } finally {
      WebSocket.create = create;
    }
    assert.strictEqual(headers['User-Agent'], client.options.http.headers['User-Agent']);
  },
};

for (const [name, [browser, os, userAgent, brand]] of Object.entries(EXPECTED)) {
  tests[`${name}: same identity over HTTP and WebSocket`] = async () => {
    const result = await login(name);
    const { rest, superProperties } = result;
    assert.match(assertSameUserAgent(result), userAgent);
    assert.strictEqual(superProperties.browser, browser);
    assert.strictEqual(superProperties.os, os);
    if (brand) {
      const major = rest['User-Agent'].match(/Chrome\/(\d+)/)[1];
      assert.ok(rest['sec-ch-ua'].includes(`"${brand}"`));
      assert.ok(rest['sec-ch-ua'].includes(`"Chromium";v="${major}"`));
      assert.strictEqual(rest['sec-ch-ua-platform'], '"Windows"');
    } else {
      assert.deepStrictEqual(
        Object.keys(rest).filter(key => key.startsWith('sec-ch')),
        [],
      );
    }
    for (const key of DESKTOP_ONLY) assert.strictEqual(key in superProperties, name === 'desktop', key);
  };
}

server.once('listening', async () => {
  const results = await Promise.all(
    Object.entries(tests).map(async ([name, fn]) => {
      try {
        await fn();
        console.log(`PASS ${name}`);
        return true;
      } catch (error) {
        console.log(`FAIL ${name} -> ${error.stack}`);
        return false;
      }
    }),
  );
  const failures = results.filter(ok => !ok).length;
  console.log(failures ? `${failures} check(s) failed` : 'All checks passed');
  process.exit(failures ? 1 : 0);
});
