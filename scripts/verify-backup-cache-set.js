#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const BackupManager = require('../src/managers/BackupManager');
const { Client } = require('../src/index');

const client = new Client({ intents: 0 });
const manager = client.backups;
assert.ok(manager?.cache, 'client.backups.cache missing');

const data = {
  id: 'test-backup-id',
  name: 'Guild',
  guildID: '1',
  createdTimestamp: Date.now(),
  channels: { categories: [], others: [] },
  roles: [],
};

const id = manager.cache.set('test-backup-id', data);
assert.equal(id, 'test-backup-id');
const got = manager.cache.get('test-backup-id');
assert.ok(got);
assert.equal(got.id, 'test-backup-id');
assert.equal(got.data.name, 'Guild');
manager.cache.delete('test-backup-id');
assert.equal(manager.cache.get('test-backup-id'), undefined);

console.log('verify-backup-cache-set: ok');