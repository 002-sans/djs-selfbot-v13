'use strict';

/* Regression checks (no network): node scripts/verify-fixes.js */
const assert = require('node:assert');
const { join } = require('node:path');
const root = process.argv[2] ?? join(__dirname, '..');
const load = path => require(join(root, 'src', path));
const lib = load('index.js');
const Base = load('structures/BaseMessageComponent.js');
const Modal = load('structures/Modal.js');
const MessagePayload = load('structures/MessagePayload.js');
const CommandManager = load('managers/ApplicationCommandManager.js');
const handlers = load('client/websocket/handlers/index.js');
const { Events } = load('util/Constants.js');

const client = new lib.Client();
const button = { type: 2, style: 1, label: 'ok', custom_id: 'btn' };
const select = { type: 3, custom_id: 'menu_1', options: [{ label: 'a', value: 'a' }] };
const unknown = { type: 99 };
const row = (...components) => ({ type: 1, components });
const container = (...components) => ({ type: 17, components });
const text = { type: 10, content: 'a' };
const message = (...components) =>
  new lib.Message(client, { id: '1', channel_id: '2', type: 0, author: { id: '3' }, components });
let failures = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures++;
    console.log(`FAIL ${name} -> ${String(error.message).split('\n')[0]}`);
  }
}
// Replaces client.api with a stub whose interactions.post is controlled by the test
const withPost = async (post, fn) => {
  Object.defineProperty(client, 'api', { value: { interactions: { post } }, configurable: true });
  try {
    await fn();
  } finally {
    delete client.api;
  }
};

(async () => {
  await test('received unknown component in container > row', () => {
    const m = message(unknown, container(unknown, row(unknown, button)));
    assert.strictEqual(m.components.length, 1);
    assert.strictEqual(m.components[0].toJSON().components[0].components.length, 1);
    assert.strictEqual(m.resolveComponent('btn').customId, 'btn');
  });
  await test('received section with unknown accessory', () => {
    const m = message({ type: 9, components: [text, unknown], accessory: unknown });
    assert.strictEqual(m.components[0].toJSON().components.length, 1);
    assert.strictEqual(m.resolveComponent('nope'), null);
  });
  await test('sending an unknown component still throws', () =>
    assert.throws(() => Base.create(container(row(unknown))), /MessageComponentType/));
  await test('container colour and file survive toJSON', () => {
    const json = Base.create({
      ...container({ type: 13, file: { url: 'attachment://a.txt' } }),
      accent_color: 255,
    }).toJSON();
    assert.strictEqual(json.accent_color, 255);
    assert.strictEqual(json.components[0].file.url, 'attachment://a.txt');
  });
  await test('every handler emits a named event', () => {
    const names = ['MESSAGE_ACK', 'SESSIONS_REPLACE', 'SOUNDBOARD_SOUNDS', 'PASSIVE_UPDATE_V2', 'AUTH_SESSION_CHANGE'];
    for (const name of names) {
      let received = false;
      client.once(Events[name], () => (received = true));
      handlers[name](client, { d: name === 'SESSIONS_REPLACE' ? [{ session_id: 'x' }] : {} });
      assert.ok(Events[name] && received, name);
    }
    assert.strictEqual(client.sessions.cache.has(undefined), false);
  });
  await test('allowedMentions everyone is checked against permissions', () => {
    const target = { client, guild: {}, channel: { permissionsFor: () => new lib.Permissions(0n) } };
    const payload = new MessagePayload(target, { content: 'a', allowedMentions: { parse: ['everyone', 'users'] } });
    assert.deepStrictEqual(payload.resolveData().data.allowed_mentions.parse, ['users']);
  });
  await test('application command data is transformed', () =>
    assert.strictEqual(CommandManager.transformCommand({ name: 'ping', description: 'd' }).name, 'ping'));
  await test('restricted guilds can be added and removed', async () => {
    const edits = [];
    client.settings._patch({ restricted_guilds: ['1'] });
    client.settings.edit = data => edits.push(data.restricted_guilds);
    await client.settings.addRestrictedGuild('2');
    await client.settings.removeRestrictedGuild('1');
    delete client.settings.edit;
    assert.deepStrictEqual(edits, [['1', '2'], []]);
  });
  await test('selectMenu accepts a customId with a digit, nested in a container', () =>
    withPost(
      ({ data }) => {
        assert.strictEqual(data.data.custom_id, 'menu_1');
        setImmediate(() => client.emit('messageCreate', { nonce: data.nonce, ok: true }));
        return Promise.resolve();
      },
      async () => assert.ok((await message(container(row(select))).selectMenu('menu_1', ['a'])).ok),
    ));
  await test('selectMenu reports a missing menu', () =>
    assert.throws(() => message(row(button)).selectMenu('nope'), { code: 'SELECT_MENU_NOT_FOUND' }));
  await test('clickButton rejects when the request fails', () =>
    withPost(
      () => Promise.reject(new Error('HTTP 400')),
      () => assert.rejects(message(row(button)).clickButton('btn'), /HTTP 400/),
    ));
  await test('modal with unknown components refuses to submit', () => {
    const raw = { custom_id: 'm', title: 't', application: { id: '1' }, channel_id: '2' };
    const bad = new Modal({ ...raw, components: [{ type: 18, component: {} }] }, client);
    bad.toJSON();
    assert.strictEqual(bad.hasUnsupportedComponents, true);
    const good = new Modal({ ...raw, components: [row({ type: 4, custom_id: 'i', style: 1 })] }, client);
    assert.strictEqual(good.hasUnsupportedComponents, false);
  });
  await test('joinVoice opens the Go Live when stream is used with a videoLink', async () => {
    for (const [data, expected] of [
      [{ videoLink: 'a.mp4', stream: true }, 1],
      [{ videoLink: 'a.mp4', streamLink: 'b.mp4' }, 1],
      [{ videoLink: 'a.mp4' }, 0],
    ]) {
      let opened = 0;
      const session = new lib.VoiceSession({ client }, { id: '1' }, data);
      Object.assign(session, {
        _connectUdp: () => Promise.resolve(),
        _sendState: () => Promise.resolve(),
        _ensureStreamConnection: () => Promise.resolve(opened++),
      });
      await session._connect();
      assert.strictEqual(opened, expected, JSON.stringify(data));
    }
  });
  await test('error codes have messages', () => {
    assert.throws(() => client.redeemNitro(1), { code: 'INVALID_NITRO' });
    assert.throws(() => client.authorizeURL('https://example.com'), { code: 'INVALID_URL' });
  });
  console.log(failures ? `${failures} failure(s)` : 'All checks passed');
  process.exit(failures ? 1 : 0);
})();
