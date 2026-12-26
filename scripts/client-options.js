'use strict';

/*
 * Explique et montre les options de `new Client()`, `client.login()` et `Discord.getBuildNumber()`.
 *
 *   node scripts/client-options.js                   Sans connexion : affiche ce que chaque device envoie
 *   TOKEN=... node scripts/client-options.js chrome  Se connecte avec le device choisi
 */
const process = require('node:process');
const Discord = require('../src/index');

function show(client) {
  const { properties } = client.options.ws;
  console.log(`  ${client.options.device.padEnd(8)} build ${properties.client_build_number} | ${properties.browser}`);
  console.log(`           ${client.options.http.headers['User-Agent']}`);
}

async function main() {
  // 1. Discord.getBuildNumber(type) : 'web' ou 'desktop'
  // Récupère le dernier build number et l'enregistre dans .djs-selfbot-v13.json
  console.log('1. Discord.getBuildNumber(type)');
  for (const type of ['web', 'desktop']) {
    try {
      console.log(`  ${type.padEnd(8)} ${await Discord.getBuildNumber(type)}`);
    } catch (error) {
      console.log(`  ${type.padEnd(8)} échec, dernier build connu utilisé (${error.message})`);
    }
  }

  // 2. new Client({ device }) : le navigateur ou l'application, en HTTP comme sur la WebSocket
  console.log('\n2. new Client({ device })');
  for (const device of ['chrome', 'firefox', 'safari', 'opera', 'desktop']) {
    const client = new Discord.Client({ device });
    show(client);
    client.destroy();
  }

  // 3. new Client({ secure, buildRestart })
  // secure       : récupère le dernier build à chaque login()
  // buildRestart : vérifie toutes les 5 minutes, et se reconnecte (cache conservé) s'il y a un nouveau build
  const client = new Discord.Client({ device: 'desktop', secure: true, buildRestart: true });
  console.log('\n3. new Client({ secure: true, buildRestart: true })');

  // 4. client.login(token, device) : le second paramètre, facultatif, remplace l'option `device`
  console.log('\n4. client.login(token, device)');
  if (!process.env.TOKEN) {
    console.log('  Pas de variable TOKEN : pas de connexion.');
    client.destroy();
    return;
  }

  client.on('ready', () => {
    console.log(`  Connecté : ${client.user.username}`);
    show(client);
  });
  client.on('shardReconnecting', () => console.log('  Reconnexion...'));
  await client.login(process.env.TOKEN, process.argv[2]);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
