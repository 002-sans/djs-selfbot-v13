// Join a channel and play music, like a Discord bot.

/*
Install:
- An Opus library: @discordjs/opus or opusscript
- An encryption packages:
  + sodium (best performance)
  + libsodium-wrappers
  + @stablelib/xchacha20poly1305
- ffmpeg (install and add to your system environment)
*/

const { Client } = require('../../src/index');
const ytdl = require('@distube/ytdl-core');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  const channel = client.channels.cache.get('voice_id');
  // The UDP connection, needed to send or receive audio and video, is only opened with a media link
  const voice = await client.voice.joinVoice(channel, {
    mute: false,
    deaf: false,
    videoLink: 'video.mp4',
    audio: false,
  });
  const { connection } = voice;
  const dispatcher = connection.playAudio(
    ytdl('https://www.youtube.com/watch?v=3KadWjpqDXs', {
      quality: 'highestaudio',
    }),
  );
  dispatcher.on('start', () => {
    console.log('audio is now playing!');
    dispatcher.pause();
    setTimeout(() => {
      dispatcher.resume();
    }, 5_000);
    dispatcher.setVolume(0.5);
  });

  dispatcher.on('finish', () => {
    console.log('audio has finished playing!');
  });
  dispatcher.on('error', console.error);

  setTimeout(() => {
    voice.disconnect();
  }, 30_000);
});

client.login('token');
