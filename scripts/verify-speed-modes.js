'use strict';

const assert = require('node:assert/strict');
const zlib = require('node:zlib');
require('../src/index');
const WebSocketManager = require('../src/client/websocket/WebSocketManager');
const WebSocketShard = require('../src/client/websocket/WebSocketShard');
const loadMaster = require('../src/managers/backup/load');
const RateLimitError = require('../src/rest/RateLimitError');
const RequestHandler = require('../src/rest/RequestHandler');
const { Status } = require('../src/util/Constants');

function createMockGuild(apiRequestMethod, backups = { interval: 150, channels: 2 }) {
  const events = [];
  let nextId = 1;
  const guild = {
    id: 'guild',
    features: [],
    premiumTier: 'NONE',
    roles: { cache: { find: () => null } },
    client: { options: { apiRequestMethod, backups } },
    channels: {
      async create(name, options) {
        const start = Date.now();
        if (options.parent) assert.ok(options.parent.id, `parent of ${name} must be created first`);
        await new Promise(resolve => setTimeout(resolve, 5));
        events.push({ name, start, parent: options.parent?.name ?? null });
        return { id: String(nextId++), name, permissionOverwrites: { set: async () => {} } };
      },
    },
  };
  return { guild, events };
}

const text = name => ({ type: 'GUILD_TEXT', name, permissions: [], messages: [], threads: [] });

function createBackup() {
  return {
    channels: {
      categories: [
        { name: 'cat-a', permissions: [], children: [text('a1'), text('a2'), text('a3')] },
        { name: 'cat-b', permissions: [], children: [text('b1')] },
      ],
      others: [text('o1')],
    },
  };
}

async function verifySequentialBatches() {
  const { guild, events } = createMockGuild('Sequential');
  await loadMaster.loadChannels(guild, createBackup(), {});

  assert.deepEqual(
    events.map(e => e.name),
    ['cat-a', 'a1', 'a2', 'a3', 'cat-b', 'b1', 'o1'],
  );
  assert.equal(events.find(e => e.name === 'a1').parent, 'cat-a');
  assert.equal(events.find(e => e.name === 'b1').parent, 'cat-b');

  const startOf = name => events.find(e => e.name === name).start;
  assert.ok(startOf('a3') - startOf('a2') >= 140, 'after 2 channels, wait interval before the next batch');
  assert.ok(startOf('b1') - startOf('a2') >= 140, 'global channel queue keeps interval across categories');
  console.log('✓ Sequential: 2 channels, pause, 2 channels — global queue + client.options.backups');
}

async function verifyBurst() {
  const { guild, events } = createMockGuild('Burst');
  await loadMaster.loadChannels(guild, createBackup(), {});
  assert.equal(events.length, 7);
  const startOf = name => events.find(e => e.name === name).start;
  assert.ok(startOf('a3') - startOf('a2') >= 140, 'Burst still respects backups.interval');
  console.log('✓ Burst: backups.interval still respected (Burst only skips rate-limit waits)');
}

function createHeaders(entries) {
  const map = new Map(Object.entries(entries));
  return { get: key => map.get(key) ?? null };
}

async function verifyRestBurst() {
  const manager = {
    client: {
      options: { apiRequestMethod: 'burst', restTimeOffset: 0, retryLimit: 1, invalidRequestWarningInterval: 0 },
      listenerCount: () => 0,
      emit: () => {},
    },
    globalLimit: 50,
    globalRemaining: 50,
    globalReset: null,
  };
  const handler = new RequestHandler(manager);
  handler.remaining = 0;
  handler.reset = Date.now() + 60_000;

  let calls = 0;
  const request = {
    method: 'post',
    path: '/channels',
    route: '/channels',
    retries: 0,
    make: async () => {
      calls++;
      return {
        ok: false,
        status: 429,
        headers: createHeaders({ 'retry-after': '5', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset-after': '5' }),
      };
    },
  };

  const started = Date.now();
  await assert.rejects(handler.push(request), err => err instanceof RateLimitError && err.timeout > 0);
  assert.equal(calls, 1, 'Burst must send immediately even when the route is marked limited');
  assert.ok(Date.now() - started < 500, 'Burst must not wait retry_after');

  // The user's restGlobalRateLimit throttle is an interval and must still be respected in Burst
  manager.globalRemaining = 0;
  manager.globalReset = Date.now() + 200;
  const okHandler = new RequestHandler(manager);
  const throttledStart = Date.now();
  await okHandler.push({
    method: 'get',
    path: '/users/@me',
    route: '/users/@me',
    retries: 0,
    make: async () => ({
      ok: true,
      status: 200,
      headers: createHeaders({ 'content-type': 'text/plain' }),
      arrayBuffer: async () => new ArrayBuffer(0),
    }),
  });
  assert.ok(Date.now() - throttledStart >= 180, 'Burst must respect restGlobalRateLimit');

  manager.client.options.apiRequestMethod = 'Sequential';
  assert.equal(handler.burst, false);
  console.log('✓ REST Burst: ignores retry_after / route limits, still respects restGlobalRateLimit');
}

async function verifyNativeInflate() {
  const packets = [];
  const shard = Object.create(WebSocketShard.prototype);
  shard.manager = { client: { emit: () => {} }, debugging: false };
  shard.id = 0;
  shard._handleRaw = raw => packets.push(JSON.parse(Buffer.from(raw).toString()));
  shard._createNativeInflate();

  const deflate = zlib.createDeflate();
  const frames = [];
  deflate.on('data', chunk => frames.push(chunk));
  const flush = () => new Promise(resolve => deflate.flush(zlib.constants.Z_SYNC_FLUSH, resolve));

  const payloads = [
    { op: 10, d: { heartbeat_interval: 41250 } },
    { op: 0, t: 'READY', d: { big: 'x'.repeat(200_000) } },
  ];
  for (const payload of payloads) {
    frames.length = 0;
    deflate.write(JSON.stringify(payload));
    await flush();
    const frame = Buffer.concat(frames);
    // Split the frame to exercise the "wait for 00 00 ff ff" path
    const mid = Math.floor(frame.length / 2);
    shard.onMessage({ data: frame.subarray(0, mid) });
    shard.onMessage({ data: frame.subarray(mid) });
  }
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.deepEqual(packets, payloads);

  shard._destroyNativeInflate();
  assert.equal(shard.nativeInflate, null);
  console.log('✓ WebSocket: node:zlib zlib-stream fallback decodes split frames in order');
}

function verifyDebugAndRedaction() {
  const debugs = [];
  const shard = Object.create(WebSocketShard.prototype);
  shard.id = 0;
  shard.manager = { debugging: true, debug: msg => debugs.push(msg) };
  shard.connection = { readyState: 1, send: () => {} };
  shard._send({ op: 2, d: { token: 'super-secret', properties: {} } });
  assert.ok(debugs[0].includes('[REDACTED]'));
  assert.ok(!debugs[0].includes('super-secret'));

  shard.manager.debugging = false;
  shard._send({ op: 1, d: 1 });
  assert.equal(debugs.length, 1, 'no debug string built without listeners');
  console.log('✓ WebSocket: send debug skipped without listeners, token redacted in IDENTIFY');
}

function verifyPacketQueueOrder() {
  const order = [];
  const manager = Object.create(WebSocketManager.prototype);
  Object.defineProperty(manager, 'packetQueue', { value: [] });
  manager.status = Status.CONNECTING;
  manager.client = { emit: (_event, packet) => order.push(packet.t) };

  manager.handlePacket({ t: 'Q1' });
  manager.handlePacket({ t: 'Q2' });
  manager.status = Status.READY;
  manager.handlePacket({ t: 'LIVE' });
  assert.deepEqual(order, ['Q1', 'Q2', 'LIVE']);
  assert.equal(manager.packetQueue.length, 0);
  console.log('✓ WebSocket: queued packets drained in order before live packets');
}

// The REST global delay timer is unref'd; keep the process alive while checks run
const keepAlive = setInterval(() => {}, 1_000);

(async () => {
  await verifySequentialBatches();
  await verifyBurst();
  await verifyRestBurst();
  await verifyNativeInflate();
  verifyDebugAndRedaction();
  verifyPacketQueueOrder();
  console.log('\nAll speed-mode checks passed.');
  clearInterval(keepAlive);
})().catch(err => {
  console.error(err);
  process.exit(1);
});
