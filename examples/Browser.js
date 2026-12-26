// Choose the browser the client appears as, with the second parameter of login().
// The same User-Agent is used for the HTTP requests and the WebSocket.
//
// Available values (case-insensitive):
//   'chrome', 'brave', 'firefox', 'safari', 'edge', 'opera'
//   'desktop' - Discord application (aliases: 'application', 'app')

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', () => {
  console.log(`${client.user.username} is ready!`);
  console.log(`User-Agent: ${client.options.http.headers['User-Agent']}`);
});

client.login(process.env.TOKEN ?? 'token', 'firefox');
