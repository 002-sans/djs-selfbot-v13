'use strict';

/* Secure, restart and getBuildNumber checks (local servers only): node scripts/verify-builds.js */
const assert = require('node:assert');
const { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const http = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { promisify } = require('node:util');
const zlib = require('node:zlib');
const { Response } = require('undici');
const { WebSocketServer } = require('ws');
const root = process.argv[2] ?? join(__dirname, '..');
const Discord = require(join(root, 'src', 'index.js'));
const { config } = require(join(root, 'src/util/BuildProperties.js'));

const directory = mkdtempSync(join(tmpdir(), 'djs-builds-'));
config.file = join(directory, 'builds.json');
config.interval = 100;
config.timeout = 300;

// Fake API, Electron repository and Discord manifest
const state = { build: 800_000, version: '1.0.9300', electron: '44.1.0', mode: 'ok', hits: {} };
const api = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  state.hits[pathname] = (state.hits[pathname] ?? 0) + 1;
  if (state.mode === 'timeout') return;
  if (state.mode === 'error') {
    response.statusCode = 500;
    response.end('no');
  } else if (state.mode === 'malformed') {
    response.end('{"message":"Resource not yet loaded; try again later","retry_after":3.0}');
  } else if (pathname.endsWith('/DEPS')) {
    response.statusCode = state.mode === 'no-electron' ? 404 : 200;
    response.end("vars = {\n  'chromium_version':\n    '152.0.7977.169',\n}");
  } else if (pathname === '/manifest') {
    response.end(
      JSON.stringify({ full: { host_version: state.version.split('.').map(Number) }, metadata_version: 99 }),
    );
  } else {
    const web = pathname.endsWith('/web');
    response.end(
      JSON.stringify({
        client: {
          build_number: state.build,
          build_hash: 'abc',
          release_channel: 'stable',
          version: web ? null : state.version,
          electron_version: web ? null : state.electron,
        },
        browser: web ? { type: 'Chrome', version: '161.0.0.0' } : undefined,
      }),
    );
  }
});

// Fake gateway, going up to READY
const gateway = new WebSocketServer({ port: 0, host: '127.0.0.1' });
const identifies = [];
const presences = [];
let resumes = 0;
gateway.on('connection', socket => {
  const deflate = zlib.createDeflate();
  deflate.on('data', chunk => socket.send(chunk));
  const send = packet => {
    deflate.write(JSON.stringify(packet));
    deflate.flush(zlib.constants.Z_SYNC_FLUSH);
  };
  send({ op: 10, d: { heartbeat_interval: 45_000 } });
  socket.on('message', raw => {
    const { op, d } = JSON.parse(raw);
    if (op === 1) send({ op: 11 });
    if (op === 6) resumes++;
    if (op === 3) presences.push(d);
    if (op !== 2) return;
    identifies.push(d);
    send({
      op: 0,
      t: 'READY',
      s: 1,
      d: {
        user: { id: '1', username: 'test', discriminator: '0' },
        session_id: `session${identifies.length}`,
        resume_gateway_url: `ws://127.0.0.1:${gateway.address().port}`,
        guilds: [
          { id: '10', name: 'guild', channels: [], roles: [], emojis: [], stickers: [], members: [], threads: [] },
        ],
        private_channels: [],
        relationships: [],
        notes: {},
        user_settings: {},
        user_guild_settings: [],
      },
    });
  });
});

const clients = [];
async function connect(token, options) {
  const client = new Discord.Client(options);
  clients.push(client);
  client.readyCount = 0;
  client.on('ready', () => client.readyCount++);
  client.rest.fetch = url => {
    const body = url.endsWith('/gateway') ? { url: `ws://127.0.0.1:${gateway.address().port}` } : {};
    return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
  };
  await client.login(token);
  await waitFor(() => client.readyCount === 1, `${token} ready`);
  return client;
}
async function waitFor(condition, name) {
  for (let i = 0; i < 250; i++) {
    if (condition()) return;
    await sleep(20);
  }
  throw new Error(`Timeout: ${name}`);
}
const identifiesOf = token => identifies.filter(d => d.token === token);
const readFile = () => JSON.parse(readFileSync(config.file, 'utf8'));

// Run in order: they share the local file
const tests = {
  'secure falls back when the API fails': async () => {
    for (const mode of ['error', 'malformed', 'timeout']) {
      state.mode = mode;
      const client = await connect(`fallback-${mode}`, { secure: true });
      assert.strictEqual(identifiesOf(`fallback-${mode}`)[0].properties.client_build_number, 698_700);
      await assert.rejects(Discord.getBuildNumber('web'));
      client.destroy();
    }
    assert.ok(!existsSync(config.file));
    state.mode = 'ok';
  },
  'getBuildNumber checks its type': async () => {
    for (const type of [undefined, 'windows', 'constructor']) {
      await assert.rejects(Discord.getBuildNumber(type), { code: 'INVALID_TYPE' });
    }
  },
  'getBuildNumber never mixes Electron and Chromium versions': async () => {
    state.mode = 'no-electron';
    assert.strictEqual(await Discord.getBuildNumber('desktop'), 800_000);
    const client = new Discord.Client();
    const { properties } = client.options.ws;
    assert.strictEqual(properties.client_build_number, 800_000);
    assert.strictEqual(properties.client_version, '1.0.9236');
    assert.match(properties.browser_user_agent, /discord\/1\.0\.9236 Chrome\/138\.\S+ Electron\/37\.6\.0/);
    client.destroy();
    state.mode = 'ok';
  },
  'getBuildNumber saves both types and new clients use them': async () => {
    assert.strictEqual(await Discord.getBuildNumber('desktop'), 800_000);
    assert.strictEqual(await Discord.getBuildNumber('web'), 800_000);
    const file = readFile();
    assert.deepStrictEqual(Object.keys(file).sort(), ['desktop', 'web']);
    assert.strictEqual(file.web.build_hash, 'abc');

    const desktop = await connect('desktop');
    const web = await connect('web', { device: 'web' });
    const [d, w] = ['desktop', 'web'].map(token => identifiesOf(token)[0].properties);
    assert.strictEqual(d.client_version, '1.0.9300');
    assert.strictEqual(d.native_build_number, 99);
    assert.strictEqual(d.browser_version, '44.1.0');
    assert.match(d.browser_user_agent, /discord\/1\.0\.9300 Chrome\/152\.0\.7977\.169 Electron\/44\.1\.0/);
    assert.strictEqual(w.client_build_number, 800_000);
    assert.match(w.browser_user_agent, /Chrome\/161\.0\.0\.0/);
    assert.ok(!('build_hash' in d) && !('build_hash' in w));
    desktop.destroy();
    web.destroy();
  },
  'a failed Chromium lookup keeps the previous application version': async () => {
    const previous = { ...state };
    Object.assign(state, { mode: 'no-electron', version: '1.0.9400', electron: '45.0.0' });
    await Discord.getBuildNumber('desktop');
    let build = readFile().desktop;
    assert.deepStrictEqual(
      [build.version, build.electron_version, build.native_build_number],
      ['1.0.9300', '44.1.0', 99],
    );
    assert.strictEqual(build.chrome_version, '152.0.7977.169');
    state.mode = 'ok';
    await Discord.getBuildNumber('desktop');
    build = readFile().desktop;
    assert.deepStrictEqual([build.version, build.electron_version], ['1.0.9400', '45.0.0']);
    Object.assign(state, previous);
    await Discord.getBuildNumber('desktop');
  },
  'destroy during the build request cancels the login': async () => {
    state.mode = 'timeout';
    const { interval } = config;
    config.interval = 1;
    const client = new Discord.Client({ restart: true });
    const login = client.login('destroyed');
    client.destroy();
    await assert.rejects(login, { code: 'TOKEN_INVALID' });
    config.interval = interval;
    state.mode = 'ok';
    state.hits = {};
    await sleep(250);
    assert.deepStrictEqual(state.hits, {});
    assert.strictEqual(identifiesOf('destroyed').length, 0);
  },
  'restart is a boolean, and buildRestart its deprecated name': () => {
    assert.throws(() => new Discord.Client({ restart: 'yes' }), { code: 'CLIENT_INVALID_OPTION' });
    for (const [options, expected] of [
      [{}, false],
      [{ restart: true }, true],
      [{ buildRestart: true }, true],
    ]) {
      const client = new Discord.Client(options);
      assert.strictEqual(client.options.restart, expected);
      client.destroy();
    }
  },
  'restart opens a new session and keeps the cache': async () => {
    const options = { restart: true };
    const [a, b, idle] = await Promise.all([
      connect('restart-a', { ...options }),
      connect('restart-b', { ...options, device: 'firefox' }),
      connect('no-restart'),
    ]);
    const guild = a.guilds.cache.get('10');
    a.presence.set({ status: 'dnd', activities: [{ name: 'game', type: 'PLAYING' }], afk: false });
    a.on('shardReconnecting', () => (a.reconnections = (a.reconnections ?? 0) + 1));

    await sleep(350);
    assert.strictEqual(identifiesOf('restart-a').length, 1, 'same build must not restart');

    presences.length = 0;
    state.build = 800_001;
    await waitFor(() => identifiesOf('restart-a').length === 2 && identifiesOf('restart-b').length === 2, 'restart');
    await waitFor(() => a.ws.shards.first().status === 0 && b.ws.shards.first().status === 0, 'ready again');
    const [, second] = identifiesOf('restart-a');
    assert.strictEqual(second.properties.client_build_number, 800_001);
    assert.strictEqual(identifiesOf('restart-b')[1].properties.client_build_number, 800_001);
    assert.strictEqual(identifiesOf('restart-b')[1].properties.browser, 'Firefox');
    assert.strictEqual(second.presence.status, 'dnd');
    // Activities are sent after READY
    await waitFor(() => presences.some(p => p.status === 'dnd' && p.activities[0]?.name === 'game'), 'activities');
    assert.strictEqual(a.presence.status, 'dnd');
    assert.strictEqual(a.guilds.cache.get('10'), guild);
    assert.strictEqual(a.token, 'restart-a');
    assert.strictEqual(a.readyCount, 1);
    assert.strictEqual(a.reconnections, 1);
    assert.ok(a.isReady());
    assert.strictEqual(resumes, 0);
    assert.strictEqual(readFile().desktop.build_number, 800_001);

    // An older build is ignored, a new application version is not
    state.build = 800_000;
    await sleep(350);
    assert.strictEqual(identifiesOf('restart-a').length, 2, 'older build must not restart');
    state.version = '1.0.9301';
    await waitFor(() => identifiesOf('restart-a').length === 3, 'new version');
    assert.strictEqual(identifiesOf('restart-b').length, 2);
    assert.strictEqual(identifiesOf('no-restart').length, 1);
    idle.destroy();
    b.destroy();
  },
  'clients share the same requests and destroy stops them': async () => {
    const more = await Promise.all([1, 2, 3].map(i => connect(`shared-${i}`, { restart: true })));
    state.hits = {};
    await sleep(550);
    const hits = state.hits['/api/windows'];
    assert.ok(hits >= 2 && hits <= 6, `${hits} requests for ${more.length + 1} clients`);
    for (const client of clients) client.destroy();
    await sleep(100);
    state.hits = {};
    await sleep(350);
    assert.deepStrictEqual(state.hits, {});
  },
  'a corrupted, outdated or read-only file is not fatal': async () => {
    const script = `
      const { config } = require(${JSON.stringify(join(root, 'src/util/BuildProperties.js'))});
      config.file = process.argv[1];
      const { Client } = require(${JSON.stringify(join(root, 'src/index.js'))});
      const client = new Client();
      console.log(client.options.ws.properties.client_build_number);
      client.destroy();`;
    // Not execFileSync: blocking this process lets the kept-alive connections to the fake API expire
    const execFile = promisify(require('node:child_process').execFile);
    for (const content of ['{', 'null', '{"desktop":null}', '{"desktop":{"build_number":5}}']) {
      writeFileSync(config.file, content);
      const { stdout } = await execFile(process.execPath, ['-e', script, config.file]);
      assert.strictEqual(stdout.trim(), '698700', content);
    }
  },
  'an unwritable file still returns the build number': async () => {
    config.file = join(directory, 'missing', 'builds.json');
    assert.strictEqual(await Discord.getBuildNumber('web'), state.build);
  },
};

async function main() {
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${api.address().port}`;
  Object.assign(config, { api: `${url}/api`, electron: `${url}/electron`, manifest: `${url}/manifest` });

  let failures = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try {
      await fn();
      console.log(`PASS ${name}`);
    } catch (error) {
      failures++;
      console.log(`FAIL ${name} -> ${error.stack}`);
    }
  }
  rmSync(directory, { recursive: true, force: true });
  console.log(failures ? `${failures} check(s) failed` : 'All checks passed');
  process.exit(failures ? 1 : 0);
}

main();
