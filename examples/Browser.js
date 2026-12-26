// Choose the browser the client appears as, with the `device` option.
// The same User-Agent is used for the HTTP requests and the WebSocket.
//
// Browsers (case-insensitive): 'chrome' (or 'web'), 'firefox', 'safari', 'opera'
// Discord application: 'desktop' (or 'application', 'app')
// See Device.js for mobile and console devices.

const { Client } = require('../src/index');

const client = new Client({ device: 'firefox' });

client.on('ready', () => {
  console.log(`${client.user.username} is ready!`);
  console.log(`User-Agent: ${client.options.http.headers['User-Agent']}`);
});

client.login(process.env.TOKEN ?? 'token');

// Same thing, with the second parameter of login():
// client.login('token', 'firefox');
