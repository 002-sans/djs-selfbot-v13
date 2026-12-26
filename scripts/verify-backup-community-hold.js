'use strict';

const assert = require('node:assert');
const C = require('../src/managers/backup/community');

assert.strictEqual(C.TEMP_COMMUNITY_HOLD_CHANNEL, 'terminal');
assert.strictEqual(C.isCommunityEnabled({ community: { enabled: true } }), true);
assert.strictEqual(
  C.isCommunityChannelData({ rulesChannel: true, name: 'règles' }),
  true,
);
const names = C.getCommunityReservedNames({
  community: { enabled: true },
  channels: {
    categories: [{ children: [{ name: 'info', rulesChannel: true }] }],
    others: [],
  },
});
assert.ok(names.has('info'));
console.log('verify-backup-community-hold OK');