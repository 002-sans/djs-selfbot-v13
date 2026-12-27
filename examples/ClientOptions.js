// Les options `device`, `secure` et `restart` de new Client().
// Lancer : TOKEN=... node examples/ClientOptions.js
// Guide complet : docs/client-options.md

const { Client } = require('../src/index');

const client = new Client({
  // device : l'appareil que Discord voit (navigateur, application, téléphone, console).
  // Défaut : 'desktop'. Les majuscules sont ignorées, un nom inconnu lève une erreur.
  //   Navigateurs : 'chrome' (ou 'web'), 'firefox', 'safari', 'opera'
  //   Application : 'desktop' (ou 'application', 'app')
  //   Mobile      : 'android' (ou 'mobile'), 'ios' (ou 'iphone')
  //   Autres      : 'ps5', 'xbox', 'vr'
  device: 'chrome',

  // secure : récupère le dernier build de Discord à chaque login(), avant de se connecter.
  // Le client annonce ainsi une version à jour. Si la récupération échoue, il se connecte
  // quand même, avec le dernier build connu.
  // Défaut : false (aucune requête, le dernier build connu est utilisé).
  secure: true,

  // restart : vérifie toutes les 5 minutes si Discord a publié un nouveau build.
  // Si oui, le client se reconnecte tout seul avec ce build, en gardant le cache et la présence.
  // Récupère aussi le dernier build au login(), comme `secure`.
  // Attention : un appel vocal ou un stream en cours peut être coupé.
  // Défaut : false.
  restart: true,
});

// Émis une seule fois : une reconnexion causée par `restart` n'émet pas `ready` à nouveau.
client.on('ready', () => {
  const { browser, client_build_number: build } = client.options.ws.properties;
  console.log(`Connecté : ${client.user.username}`);
  console.log(`device  : ${client.options.device} (${browser})`);
  console.log(`secure  : ${client.options.secure}, build ${build}`);
  console.log(`restart : ${client.options.restart}`);
});

// Émis à chaque reconnexion, dont celles de `restart`.
client.on('shardReconnecting', () => {
  console.log(`Reconnexion, build ${client.options.ws.properties.client_build_number}`);
});

client.login(process.env.TOKEN ?? 'token');

// Le second paramètre de login() remplace l'option `device` :
// client.login('token', 'firefox');
