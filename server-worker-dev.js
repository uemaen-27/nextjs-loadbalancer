const { createServer } = require('https');
const fs = require('fs');
const next = require('next');

const port = parseInt(process.argv[2], 10);
const app = next({ dev: true });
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

const httpsOptions = {
  key: fs.readFileSync(process.env.CERT_KEY_PATH),
  cert: fs.readFileSync(process.env.CERT_PATH),
};

app.prepare().then(() => {
  createServer(httpsOptions, (req, res) => {
    handle(req, res);
  }).listen(port, () => {
    console.log(`Worker: Next.js läuft mit HTTPS auf https://localhost:${port}`);
  });
});
