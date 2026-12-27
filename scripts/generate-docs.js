'use strict';

/*
 * Generates the documentation with @discordjs/docgen:
 *   npm run docs       writes docs/main.json
 *   npm run docs:test  only checks that the documentation can be generated
 */
const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

let docgen;
try {
  docgen = require.resolve('@discordjs/docgen');
} catch {
  console.error('@discordjs/docgen is not installed, run `npm install` first.');
  process.exit(1);
}

// JSDoc caches its results in the temporary directory without checking the plugins: always start from an empty one
const temp = mkdtempSync(join(tmpdir(), 'djs-docs-'));
let status = 1;
try {
  const config = join(temp, 'jsdoc.json');
  writeFileSync(config, JSON.stringify({ plugins: [join(__dirname, 'jsdoc-plugin.js')] }));
  const result = spawnSync(process.execPath, [docgen, ...process.argv.slice(2), '--jsdoc', config], {
    cwd: join(__dirname, '..'),
    env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp },
    stdio: 'inherit',
  });
  if (result.error) console.error(result.error);
  status = result.status ?? 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
process.exitCode = status;
