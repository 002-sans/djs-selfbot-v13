// https://v12.discordjs.guide/voice/receiving-audio.html#basic-usage

/*
Install:
- An Opus library: @discordjs/opus or opusscript
- An encryption packages:
  + sodium (best performance)
  + libsodium-wrappers
  + @stablelib/xchacha20poly1305
- ffmpeg (install and add to your system environment)
*/

const fs = require('fs');
const { Client } = require('../../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const channel = client.channels.cache.get('voice_id');
  // The UDP connection, needed to send or receive audio and video, is only opened with a media link
  const voice = await client.voice.joinVoice(channel, {
    mute: true,
    deaf: false,
    videoLink: 'video.mp4',
    audio: false,
  });
  const { connection } = voice;

  const connectionStream = await connection.joinStreamConnection('user_id');
  const video = connectionStream.receiver.createVideoStream('user_id', fs.createWriteStream('video.mkv'));

  video.on('ready', () => {
    console.log('FFmpeg process ready!');
    video.stream.stderr.on('data', data => {
      console.log(`FFmpeg: ${data}`);
    });
  });

  setTimeout(() => {
    video.destroy();
  }, 15_000);
});

client.login('token');
