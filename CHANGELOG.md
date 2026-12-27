# Changelog

## Unreleased

### Fixed

- **ClientVoiceManager#joinVoice** — `stream: true` était ignoré avec un `videoLink` : le Go Live est maintenant ouvert.
- **verify:builds** — le dernier test échouait avec `ECONNRESET`, car le script bloquait son propre serveur local.

### Tooling

- **npm test / npm run build** — configurations ESLint, Prettier, TypeScript et TSLint restaurées (les scripts en dépendent), et erreurs de lint corrigées. `endOfLine: auto` : pas de réécriture des fins de ligne sous Windows.

### Docs

- **npm run docs / docs:test** — `scripts/generate-docs.js` et `scripts/jsdoc-plugin.js`, qui manquaient au dépôt. Compatibles avec les versions récentes de Node.js et les types TypeScript dans la JSDoc.
- **Guide** — `docs/voice.md` : `client.voice.joinVoice()`.
- **Exemple** — `examples/ClientOptions.js` : options `device`, `secure` et `restart` expliquées.
- **README et exemples** — `client.startStream()`, `joinWsVoice()` et `joinChannel()` n'existent plus : remplacés par `client.voice.joinVoice()`.
- **JSDoc** — descriptions, types et liens manquants ou incorrects.

### Changed

- **ClientOptions#restart** — remplace `buildRestart` (déprécié, encore accepté) : `new Client({ restart: true })` reconnecte le client dès qu'il y a un nouveau build number.

## 10.9.37

### Added

- **ClientOptions#device** — accepte aussi `chrome`, `firefox`, `safari` et `opera`. `web` correspond maintenant à `chrome`.
- **ClientOptions#buildRestart** — vérifie le build Discord toutes les 5 minutes et reconnecte le client dès qu'il y en a un nouveau, en gardant le token, le cache et la présence.
- **getBuildNumber(type)** — récupère le build number `web` ou `desktop` et l'enregistre dans `.djs-selfbot-v13.json` (dossier courant), utilisé ensuite par tous les clients.
- **Docs** — guide `docs/client-options.md` et démonstration `scripts/client-options.js`.

### Changed

- **ClientOptions#secure** — remplace `getLastProperties` (déprécié). Les propriétés viennent de `cordapi.dolfi.es` au lieu du scraping de Discord.
- **ClientOptions#device** — remplace l'option `browser` de la 10.9.36 (dépréciée). Un nom inconnu lève `CLIENT_INVALID_OPTION` au lieu d'être ignoré.
- **device `desktop` (défaut)** — `os` vaut `Windows` au lieu de `Linux`, et `browser_version` est la version d'Electron, comme l'application officielle.
- **ClientProperties** — `client_build_number` n'est plus fixé à 698700 : c'est la valeur de repli quand aucun build plus récent n'est enregistré.

### Removed

- **Client#login** — navigateurs `brave` et `edge`.

## 10.9.36

### Added

- **Client#login** — second argument `browser` : `client.login(token, 'chrome')` (`chrome`, `brave`, `firefox`, `safari`, `edge`, `opera`, `desktop`). User-Agent, `sec-ch-ua`, `x-super-properties` et IDENTIFY sont cohérents entre HTTP et WebSocket. Aussi disponible via `new Client({ browser })`.

### Changed

- **WebSocket** — la connexion gateway et la connexion vocale envoient maintenant `User-Agent` et `Origin` (avant : aucun).

## 10.9.35

### Fixed

- **ClientProperties** — `client_build_number` fixé à 698700 ; il n’est plus remplacé par la valeur récupérée en ligne.
- **Components** — un composant de type inconnu dans un conteneur, une section ou une rangée ne fait plus planter la réception du message (`INVALID_TYPE`) : il est ignoré avec un log `debug`.
- **ContainerComponent / FileComponent** — `toJSON()` conserve la couleur (`accent_color`) et le fichier (`file`).
- **Events** — 18 événements (`messageAck`, `sessionsReplace`, `guildSoundboardSound*`, …) avaient un gestionnaire jamais enregistré ; ils sont maintenant émis. `guildMemberSpeaking` est émis correctement.
- **Message#selectMenu** — un customId contenant un chiffre de 0 à 4 n'est plus pris pour un index ; les menus dans un conteneur sont trouvés ; erreur `SELECT_MENU_NOT_FOUND` explicite.
- **clickButton / selectMenu / sendSlash / Modal#reply** — un échec HTTP rejette la promesse au lieu de provoquer un `unhandledRejection`.
- **Modal** — un composant inconnu ne fait plus planter `toJSON()` ; `reply()` refuse d'envoyer un formulaire incomplet (`hasUnsupportedComponents`).
- **MessagePayload** — `Permissions is not defined` quand `allowedMentions.parse` contient `everyone`.
- **ApplicationCommandManager** — `isJSONEncodable is not a function` à la création ou l'édition de commandes.
- **ClientUserSettingManager** — `addRestrictedGuild` / `removeRestrictedGuild` lisaient une propriété inexistante.
- **Interaction#isSelectMenu**, **InteractionCollector**, **redeemNitro** (code seul) et messages d'erreur manquants.

### Added

- **Proxy** — nouvelle option `new Client({ proxy })` (URL `http(s)://` ou `socks(4|5)://`, auth `user:pass@` supportée) qui route **à la fois la gateway WebSocket et le REST** via le proxy. `src/util/ProxySupport.js` construit l'agent `ws` (https-proxy-agent / socks-proxy-agent) et le dispatcher undici (ProxyAgent pour http/https, Agent + connecteur socks pour socks). Prioritaire sur `ws.agent` / `http.agent`. Deps : `https-proxy-agent`, `socks-proxy-agent`.

### Changed

- **Backups (create/clear)** — `getChannels` et `clearGuild` appellent `guild.channels.fetch()` d’abord : un cache partiel (p. ex. seulement les catégories) ne fait plus perdre les salons (enfants + hors catégorie) au backup/restore.
- **Backups (widget)** — `loadEmbedChannel` et `clearGuild` ne patchent `/guilds/:id/widget` que si l’état change (route très sur‑limitée côté Discord) ; `loadEmbedChannel` avale une éventuelle `RateLimitError` (Burst) pour ne pas faire échouer tout le restore.
- **Backups (clearGuild)** — suppression des salons : lots élargis, **`batchDelay` toujours 0** (pas d’attente entre suppressions) ; rôles/emojis gardent `backups.interval`.
- **Backups (create)** — Si `maxMessagesPerChannel <= 0`, plus d’appel `messages.fetch` (fils de forum inclus) ; pacing create allégé (`createChannels` / `createInterval`, défaut lot 8 sans pause).
- **Backups (load)** — Communauté (style discord.js-backup-v13) : salon temporaire `terminal` si `community.enabled`, salons rules/annonces/alertes créés puis typés via `setRulesChannel` / `setPublicUpdatesChannel` / `setSafetyAlertsChannel`, `setCommunity`, repositionnement, suppression de `terminal` en fin de `loadChannels`. Restore salons **2 par 2** avec **2 s** entre lots (`restoreChannels` / `restoreInterval`).
- **Typings** — `typings/backup.d.ts` et `typings/quest.d.ts` (réexport dans `index.d.ts`).
- **Dependencies** — `.npmrc` (`legacy-peer-deps=true`) : le peer obsolète `discord.js-selfbot-v13` de `@dank074/discord-video-stream` n’est plus installé (ce repo = `djs-selfbot-v13`).
- **Backups** — pacing unifié (`client.options.backups`, défaut `{ interval: 2000, channels: 2 }`) : après chaque lot de N salons, pause puis lot suivant ; file **globale** sur tout le `load` (y compris entre catégories). Même règle sur le **create** (fetch salons/emojis), `clearGuild`, rôles, emojis et bans au restore. Catégories créées une par une, hors lots. Le pacing s’applique aussi en `Burst`.
- **Client properties** — plus de fetch réseau automatique à la connexion gateway ; uniquement `Options.fetchClientProperties()` ou `getLastProperties: true` au `login()` (défaut `false`, fallback statique sinon).
- **WebSocket** — compression `zlib-stream` toujours active : `zlib-sync` si installé, sinon repli sur `node:zlib` (avant : aucune compression sans `zlib-sync`). Connexion `ws` avec `perMessageDeflate: false` et `skipUTF8Validation: true`.
- **WebSocket** — `debug` ne construit plus les messages sans listener (`JSON.stringify` de chaque paquet envoyé évité) ; le token est masqué dans le log d’IDENTIFY.
- **WebSocket** — la file de paquets reçus avant READY est vidée d’un coup et dans l’ordre (avant : un paquet par `setImmediate`, coût O(n²) et paquets live pouvant passer devant).

### Fixed

- **Backups (create)** — salons hors catégorie : filtre sur `parentId == null` (plus `!ch.parent`, sensible au cache partiel des catégories).
- **WebSocketShard.destroy** — crash `TypeError: null is not an object (evaluating 'this.connection.readyState')` : `connection.close()` pouvait mettre `this.connection` à null de façon synchrone (handler `close`). On capture désormais une référence locale stable et on lit `readyState` via `?.` (fallback `WebSocket.CLOSED`).
- **SpotifyRPC** — `toJSON()` now keeps `id` (`spotify:1` by default) and `name: "Spotify"`, serializes `details_url` / `state_url`, omits `application_id`, forces `party.id` to `spotify:<userId>`, and drops non-wire asset URL fields (`large_url` / `small_url`).
- **RichPresenceAssets.parseImage** — no longer throws during serialization; invalid images are omitted. Nested `mp:external` proxy chains are detected and stripped (re-register via `getExternal`).
- **RichPresence.getExternal** — in-memory cache (default 6 h, `externalAssetCacheLifetime`), in-flight deduplication, one retry on HTTP 429, normalized `mp:` paths in results.
- **ClientPresence.set** — gateway payload uses `toJSON()` of caller-provided activities in order; cache is updated after send. Fixed `since` parsing. `_parse` no longer mutates caller activity objects. Added `set(presence, { keepCustomStatus: false })`.
- **ClientPresence._parse** — custom status normalization uses copies only.
- **GuildJoinRequest** — `form_responses: null` is treated as an empty array.

### Added

- **BackupCacheManager.set(backupId, data)** — inject parsed backup JSON into the in-memory cache (for file-backed workflows).
- **ClientProperties** — public export (`applyToClientOptions`, `awaitLatest`, `ensureFetched`, …) from the package root.
- **DiscordAuthWebsocket.AuthEvent** — stable event names for QR remote auth (`ready`, `finish`, …).
- **RichPresence.resolveImage(client, applicationId, urlOrAsset)** — async helper to obtain stable `mp:external/...` paths for external URLs.
- **RichPresenceAssets.isNestedExternalProxy(image)** — detects nested media-proxy assets that must be re-registered.
- **ClientOptions.warnDuplicateActivities** — optional warning when multiple activities share the same `application_id`.
- **ClientOptions.externalAssetCacheLifetime** — TTL for `getExternal` cache (default 6 hours).
- **ClientOptions.backups** — `{ interval: 2000, channels: 2 }` : cadence des backups (create et load), quel que soit `apiRequestMethod` ; les catégories restent une par une.
- **ClientOptions.apiRequestMethod** (`'Sequential'` par défaut | `'Burst'`, insensible à la casse) — comme en v11. `Burst` envoie chaque requête REST immédiatement (pas de file par route, pas d’attente préventive) et un 429 rejette avec `RateLimitError` au lieu d’attendre `retry_after` (le backup passe à la suite). Les intervalles volontaires (`backups.interval`, pause après les rôles, `restGlobalRateLimit`) restent respectés. Attention : chaque 429 compte dans la limite Discord de 10 000 requêtes invalides / 10 min par IP.
- Activity constructors (**RichPresence**, **SpotifyRPC**) ignore unknown option keys so internal fields are not stored or serialized.
- Documented that **`createdTimestamp`** / gateway `created_at` may affect profile activity ordering.

### Notes (presence behaviour)

- Discord shows at most one activity per `application_id` and one native Spotify LISTENING activity.
- Profile display order may not match the array order sent in OP3; setting per-activity `createdTimestamp` (`created_at` on the wire) can influence ordering.

### Changed

- Verification scripts: `npm run verify:presence`, `npm run verify:speed`