# Options du client, login et build number

Exemple commenté : [examples/ClientOptions.js](https://github.com/yuniko-dsc/djs-selfbot-v13/blob/main/examples/ClientOptions.js).

## `device` : choisir le navigateur ou l'application

```js
const { Client } = require('djs-selfbot-v13');

const client = new Client({ device: 'chrome' });
client.login('TOKEN');
```

Le second paramètre de `login()` fait la même chose et remplace l'option :

```js
client.login('TOKEN', 'firefox');
```

| Valeur | Apparaît comme | Type de build |
|--------|----------------|---------------|
| `chrome` (alias `web`) | Chrome sur Windows | web |
| `firefox` | Firefox sur Windows | web |
| `safari` | Safari sur macOS | web |
| `opera` | Opera sur Windows | web |
| `desktop` (alias `application`, `app`), par défaut | Application Discord sur Windows | desktop |
| `android` (alias `mobile`), `ios` (alias `iphone`) | Application mobile | desktop |
| `ps5`, `xbox`, `vr` | Console ou casque VR | desktop |

- La casse est ignorée. Un nom inconnu lève l'erreur `CLIENT_INVALID_OPTION`.
- Le même User-Agent est envoyé en HTTP et sur la WebSocket.
- `android`, `ios`, `ps5`, `xbox` et `vr` ne changent que `os`, `browser` et `device` : le User-Agent reste celui de l'application Windows.

## `secure` : propriétés à jour à la connexion

```js
const client = new Client({ device: 'chrome', secure: true });
```

`login()` récupère le dernier build avant de se connecter, puis l'enregistre dans le fichier local.
Si la récupération échoue, la connexion continue avec le dernier build connu. Un build récupéré il y a moins de 5 minutes est réutilisé.

`secure` remplace `getLastProperties` (encore accepté, avec un avertissement).

## `restart` : se reconnecter à chaque nouveau build

```js
const client = new Client({ device: 'desktop', secure: true, restart: true });
```

Le build est vérifié au `login()`, puis toutes les 5 minutes. Dès qu'un build plus récent est trouvé :

1. le fichier local est mis à jour ;
2. le build number du client est mis à jour ;
3. la connexion au gateway est fermée puis rouverte immédiatement, avec une nouvelle session.

- Le token, le cache et la présence sont conservés. `ready` n'est pas émis à nouveau ; `shardReconnecting` l'est.
- Les événements reçus par Discord pendant la reconnexion sont perdus.
- Une connexion vocale ou un stream en cours peut être coupé.
- Tous les clients du processus partagent les mêmes vérifications.

`restart` remplace `buildRestart` (encore accepté, avec un avertissement).

## `getBuildNumber(type)`

```js
const Discord = require('djs-selfbot-v13');

await Discord.getBuildNumber('desktop'); // ex. 700817
await Discord.getBuildNumber('web');
```

Récupère le dernier build number, met à jour le fichier local et renvoie le nombre. La promesse est rejetée si la récupération échoue.
Les clients créés ensuite utilisent ce build. Un client déjà connecté ne change que s'il utilise `restart`.

## Fichier local

`.djs-selfbot-v13.json`, dans le dossier où le programme est lancé. Il contient pour chaque type le `build_number`, le `build_hash`, les versions et la date de mise à jour.
Il est lu par tous les clients, même sans `secure`. Le supprimer revient aux valeurs fournies avec le package. À ajouter au `.gitignore`.

```js
Discord.ClientProperties.getLocalBuild('desktop'); // Contenu du fichier, sans requête
```

## Sources

| Donnée | Source |
|--------|--------|
| Build web | `https://cordapi.dolfi.es/api/v2/properties/web` |
| Build desktop | `https://cordapi.dolfi.es/api/v2/properties/windows` |
| Version de Chromium (desktop) | dépôt GitHub d'Electron |
| Build natif (desktop) | `https://updates.discord.com` |

`cordapi.dolfi.es` est un service tiers. Ces requêtes ne contiennent pas le token, mais elles ne passent **pas** par l'option `proxy`.
