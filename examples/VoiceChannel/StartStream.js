// Go Live with a video.
// Requires ffmpeg and an Opus library (see PlayAudio.js).

const { Client } = require('../../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const channel = client.channels.cache.get(process.env.VOICE_CHANNEL_ID ?? 'voice_channel_id');
  const url = process.env.STREAM_URL ?? 'http://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';

  const voice = await client.voice.joinVoice(channel, {
    streamLink: url,
    fps: 60,
    height: 720,
    bitrate: 4500,
  });

  console.log('Stream started');

  setTimeout(() => {
    voice.pauseStream();
    console.log('Paused');
  }, 30_000);

  setTimeout(() => {
    voice.unpauseStream();
    console.log('Resumed');
  }, 45_000);

  setTimeout(async () => {
    await voice.disconnect();
    console.log('Stopped');
  }, 120_000);
});

client.login(process.env.TOKEN ?? 'token');
