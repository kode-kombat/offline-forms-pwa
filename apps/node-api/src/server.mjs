import {createApp} from './app.mjs';
const port = Number(process.env.PORT || 54260);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const server = createApp().listen(port, '127.0.0.1', () => {
  console.log(`Fieldnotes Node API: http://127.0.0.1:${port}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
