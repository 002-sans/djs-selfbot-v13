# Salons vocaux

`client.voice.joinVoice()` est le point d'entrée pour rejoindre un salon vocal, activer sa caméra ou lancer un Go Live.

## Rejoindre un salon

```js
const { Client } = require('djs-selfbot-v13');
const client = new Client();

client.on('ready', async () => {
  const voice = await client.voice.joinVoice('ID_DU_SALON', { mute: true, deaf: true });

  await voice.setMute(false);
  await voice.disconnect();
});

client.login('TOKEN');
```

Le salon peut être un ID ou un objet : salon vocal, conférence, message privé ou groupe.
Une seule session est active à la fois : rejoindre un autre salon quitte le précédent. La session active est dans `client.voice.session`.

## Avec ou sans média

| | Sans lien | Avec `streamLink` ou `videoLink` |
|---|---|---|
| Connexion | Gateway uniquement | Gateway et UDP |
| FFmpeg | Inutile | Requis |
| `mute`, `deaf` | Oui | Oui |
| Caméra et Go Live | Affichés, sans image | Lisent la vidéo |
| `voice.udp` | `false` | `true` |
| `voice.connection` | `null` | `VoiceConnection` |

La lecture d'un média demande aussi une bibliothèque Opus (`@discordjs/opus` ou `opusscript`).

## Options

| Option | Défaut | Description |
|--------|--------|-------------|
| `mute` | `false` | Couper son micro |
| `deaf` | `false` | Se mettre en sourdine |
| `video` | `false` | Afficher la caméra comme active |
| `stream` | `false` | Afficher un Go Live. Sa vidéo est celle de `streamLink`, sans elle il reste sans image |
| `streamLink` | `null` | URL ou chemin de la vidéo du Go Live |
| `videoLink` | `null` | URL ou chemin de la vidéo de la caméra |
| `preferredRegion` | `null` | Région du stream |
| `fps` | `30` | Images par seconde |
| `height` | `720` | Hauteur de la vidéo |
| `width` | 16:9 | Largeur de la vidéo, calculée depuis `height` |
| `bitrate` | `2000` | Débit vidéo, en kbps |
| `audioBitrate` | `128` | Débit audio, en kbps |
| `audio` | `true` | Lire le son du média |

`selfMute`, `selfDeaf` et `selfVideo` sont acceptés à la place de `mute`, `deaf` et `video`.

## Go Live

```js
const voice = await client.voice.joinVoice(channel, {
  streamLink: 'video.mp4',
  fps: 60,
  height: 1080,
  bitrate: 6000,
});

voice.pauseStream();
voice.unpauseStream();
voice.streamTime(60_000); // Aller à 1 minute
await voice.setStreamLink('autre-video.mp4');
await voice.setStream(false); // Arrêter le Go Live, sans quitter le salon
```

## `VoiceSession`

| Méthode ou propriété | Description |
|----------------------|-------------|
| `setMute(mute?)`, `setDeaf(deaf?)` | Micro et sourdine |
| `setVideo(video?)`, `setStream(stream?)` | Caméra et Go Live |
| `setVideoLink(link)`, `setStreamLink(link)` | Change le média, `null` pour l'arrêter |
| `pauseStream()`, `unpauseStream()` | Pause et reprise |
| `streamTime(ms)` | Va à une position, en millisecondes |
| `disconnect()` | Arrête les médias et quitte le salon |
| `channel` | Salon de la session |
| `streamKey` | Clé du stream |
| `udp`, `disconnected` | État de la session |
| `connection`, `streamConnection` | Connexions UDP du salon et du Go Live, ou `null` |

## Accéder à la connexion UDP

`voice.connection` permet de jouer un son ou d'enregistrer. Elle n'existe qu'avec un lien média :

```js
const voice = await client.voice.joinVoice(channel, { videoLink: 'video.mp4', audio: false });

voice.connection.playAudio('musique.mp3');

const audio = voice.connection.receiver.createStream('ID_UTILISATEUR', { mode: 'pcm', end: 'manual' });
```

Le chiffrement de bout en bout (DAVE) est automatique. `voice.connection.dave?.voicePrivacyCode` donne le code de confidentialité de l'appel.

## Statut d'un salon vocal

```js
await voiceChannel.setStatus('En direct');
await voiceChannel.setStatus(null); // Supprimer
```
