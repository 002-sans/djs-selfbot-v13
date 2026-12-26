// secure: fetch the latest Discord build properties on login().
// buildRestart: check for a new build every 5 minutes, and reconnect with it (the cache is kept).
// The properties are saved in .djs-selfbot-v13.json, in the working directory.

const Discord = require('../src/index');

const client = new Discord.Client({
  device: 'chrome',
  secure: true,
  buildRestart: true,
});

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  console.log(`Build used: ${client.options.ws.properties.client_build_number}`);

  // Can also be fetched manually: 'web' or 'desktop'
  console.log(`Latest desktop build: ${await Discord.getBuildNumber('desktop')}`);
});

client.on('shardReconnecting', () => console.log('Reconnecting...'));

client.login(process.env.TOKEN ?? 'token');
