const { createServer } = require('http');
const next = require('next');

const port = parseInt(process.argv[2], 10);
const app = next({ dev: false });
const handle = app.getRequestHandler();

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception im Worker:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection im Worker:', reason);
});

process.on('message', (msg) => {
  if (msg === 'shutdown') {
    console.log('Worker erhält shutdown');
    app.close(() => {
      console.log('Worker beendet HTTP-Server');
      process.exit(0);
    });

    setTimeout(() => process.exit(1), 5000);
  }
});

app.prepare().then(() => {
  createServer((req, res) => {
    handle(req, res);
  }).listen(port, () => {
    console.log(`Worker: Next.js läuft mit HTTP auf http://localhost:${port}`);
  });
});
