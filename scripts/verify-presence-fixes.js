'use strict';

const assert = require('node:assert/strict');
const { SpotifyRPC, RichPresence, RichPresenceAssets } = require('../src/index');
const { ActivityTypes } = require('../src/util/Constants');
const ClientPresence = require('../src/structures/ClientPresence');
const GuildJoinRequest = require('../src/structures/GuildJoinRequest');

function createMockClient(userId = '123456789012345678') {
  const client = {
    token: 'test-token',
    user: { id: userId },
    sessionId: 'test-session',
    options: { warnDuplicateActivities: true, externalAssetCacheLifetime: 3600000 },
    ws: {
      lastPacket: null,
      broadcast(packet) {
        this.lastPacket = packet;
      },
    },
    api: {
      applications: {
        '1352297034669101117': {
          'external-assets': {
            post: async ({ data }) =>
              data.urls.map(url => ({
                url,
                external_asset_path: `external/test/${Buffer.from(url).toString('hex').slice(0, 8)}`,
              })),
          },
        },
      },
    },
    users: { _add: () => null, cache: { get: () => null } },
    emit: () => {},
  };
  const presence = new ClientPresence(client, { user: { id: userId } });
  client.presence = presence;
  return client;
}

function testSpotifyToJSON() {
  const client = createMockClient();
  const detailsUrl = 'https://open.spotify.com/track/abc';
  const stateUrl = 'https://open.spotify.com/artist/xyz';
  const spotify = new SpotifyRPC(client, {
    application_id: '999',
    applicationId: '888',
    details: 'Song',
    state: 'Artist',
    details_url: detailsUrl,
    state_url: stateUrl,
    uid: 'must-not-serialize',
    party: { id: 'wrong', size: [1, 1] },
  });

  const json = spotify.toJSON();
  assert.equal(json.id, 'spotify:1');
  assert.equal(json.name, 'Spotify');
  assert.equal(json.details_url, detailsUrl);
  assert.equal(json.state_url, stateUrl);
  assert.equal(json.application_id, undefined);
  assert.equal(json.party.id, `spotify:${client.user.id}`);
  assert.equal(json.uid, undefined);
}

function testParseImageNoThrow() {
  const assets = {
    largeImage: 'https://i.ibb.co/x.gif',
    smallImage: null,
    largeText: 't',
    smallText: null,
    toJSON() {
      return RichPresenceAssets.prototype.toJSON.call(this);
    },
  };
  Object.setPrototypeOf(assets, RichPresenceAssets.prototype);
  assets.activity = { applicationId: '1' };

  const parsed = RichPresenceAssets.parseImage('https://i.ibb.co/x.gif');
  assert.equal(parsed, null);

  const nested =
    'mp:external/aaa/https/media.discordapp.net/external/bbb/https/i.ibb.co/x.gif';
  assert.equal(RichPresenceAssets.isNestedExternalProxy(nested), true);
  assert.equal(RichPresenceAssets.parseImage(nested), null);

  const rp = new RichPresence(createMockClient(), {
    name: 'Test',
    assets: { large_image: 'https://i.ibb.co/x.gif', large_text: 'x' },
  });
  assert.doesNotThrow(() => rp.toJSON());
}

async function testGetExternalCache() {
  const client = createMockClient();
  RichPresence._externalAssetCache.clear();
  RichPresence._externalAssetInflight.clear();

  const url = 'https://i.ibb.co/cache-test.png';
  const [a, b] = await Promise.all([
    RichPresence.getExternal(client, '1352297034669101117', url),
    RichPresence.getExternal(client, '1352297034669101117', url),
  ]);
  assert.equal(a[0].external_asset_path.startsWith('mp:'), true);
  assert.equal(b[0].external_asset_path, a[0].external_asset_path);

  const resolved = await RichPresence.resolveImage(client, '1352297034669101117', url);
  assert.match(resolved, /^mp:external\//);
}

function testClientPresenceWireOrder() {
  const client = createMockClient();
  const spotify = new SpotifyRPC(client, { details: 'A', state: 'B' });
  const rp1 = new RichPresence(client, {
    name: 'App1',
    applicationId: '111111111111111111',
    details: 'd1',
    metadata: { button_urls: ['https://example.com'] },
    syncId: 'sync-1',
    secrets: { join: 'join-secret' },
  });
  const rp2 = new RichPresence(client, {
    name: 'App2',
    applicationId: '222222222222222222',
    details: 'd2',
    createdTimestamp: 1000,
  });

  client.presence.set({
    status: 'online',
    since: 42,
    activities: [spotify, rp1, rp2],
  });

  const packet = client.ws.lastPacket;
  assert.equal(packet.d.since, 42);
  assert.equal(packet.d.activities.length, 3);
  assert.deepEqual(packet.d.activities[0], spotify.toJSON());
  assert.deepEqual(packet.d.activities[1], rp1.toJSON());
  assert.deepEqual(packet.d.activities[2], rp2.toJSON());
}

function testGuildJoinRequestNullForm() {
  const client = createMockClient();
  const guild = { id: '1' };
  assert.doesNotThrow(() => {
    const jr = new GuildJoinRequest(client, { id: '2', form_responses: null }, guild);
    assert.deepEqual(jr.responses, []);
  });
}

async function main() {
  testSpotifyToJSON();
  testParseImageNoThrow();
  await testGetExternalCache();
  testClientPresenceWireOrder();
  testGuildJoinRequestNullForm();
  console.log('verify-presence-fixes: all checks passed');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});