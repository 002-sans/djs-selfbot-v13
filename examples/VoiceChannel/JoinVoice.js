// Join a voice channel and do nothing

// Without media, only the gateway is used: no Opus library, encryption package or ffmpeg is needed.

const { Client } = require('../../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  const channel = client.channels.cache.get('voice_channel');
  const voice = await client.voice.joinVoice(channel, { mute: true, deaf: true });

  setTimeout(() => {
    voice.disconnect();
  }, 5_000);
});

client.login('token');
