const http = require('http');
const https = require('https');
const httpProxy = require('http-proxy');
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const pidusage = require('pidusage');

let MASTER_PORT = 3000;

const args = process.argv.slice(2);
const portArgIndex = args.findIndex((arg) => arg === '-p' || arg === '--port');
if (portArgIndex !== -1 && args[portArgIndex + 1]) {
  MASTER_PORT = parseInt(args[portArgIndex + 1], 10);
}

const MAX_RSS_MB = 500;
const SPAWN_THRESHOLD_MB = 400;

const IS_DEV = process.env.NODE_ENV === 'develop';

const WORKER_PORTS = [3001, 3002];
let currentPortIndex = 0;

let currentProcess = null;
let backupProcess = null;

const httpsOptions = IS_DEV
  ? {
      key: fs.readFileSync(path.join(__dirname, 'certificates', 'localhost-key.pem')),
      cert: fs.readFileSync(path.join(__dirname, 'certificates', 'localhost.pem')),
    }
  : null;

const proxy = httpProxy.createProxyServer({ ws: true });

const requestHandler = (req, res) => {
  const targetPort = WORKER_PORTS[currentPortIndex];
  proxy.web(req, res, {
    target: `http${IS_DEV ? 's' : ''}://localhost:${targetPort}`,
    secure: false,
  });
};

const server = IS_DEV ? https.createServer(httpsOptions, requestHandler) : http.createServer(requestHandler);

server.listen(MASTER_PORT, () => {
  console.log(`Master-Proxy läuft auf ${IS_DEV ? 'https' : 'http'}://localhost:${MASTER_PORT}`);
});

function monitorMemory() {
  if (!currentProcess) return;

  pidusage(currentProcess.pid, (err, stats) => {
    if (err) return;
    const rssMb = stats.memory / 1024 / 1024;

    if (rssMb > SPAWN_THRESHOLD_MB && !backupProcess) {
      const nextIndex = (currentPortIndex + 1) % 2;
      console.log(`Starte Backup auf Port ${WORKER_PORTS[nextIndex]}`);
      backupProcess = startWorker(WORKER_PORTS[nextIndex]);
    }

    if (rssMb > MAX_RSS_MB && backupProcess) {
      console.log('Switche auf neuen Worker...');

      setTimeout(() => {
        currentPortIndex = (currentPortIndex + 1) % 2;

        setTimeout(() => {
          const oldProcess = currentProcess;
          currentProcess = backupProcess;
          backupProcess = null;

          console.log('Beende alten Worker...');
          oldProcess.send('shutdown');
        }, 1000);
      }, 1000);
    }
  });
}

function startWorker(port) {
  const workerScript = IS_DEV ? 'server-worker-dev.js' : 'server-worker.js';

  let env = { ...process.env, PORT: port };

  if (IS_DEV) {
    const tmpDir = path.join(__dirname, 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir);

    const timestamp = Date.now();
    const certKeyPath = path.join(tmpDir, `localhost-key-${timestamp}.pem`);
    const certPath = path.join(tmpDir, `localhost-${timestamp}.pem`);

    fs.copyFileSync(path.join(__dirname, 'certificates', 'localhost-key.pem'), certKeyPath);
    fs.copyFileSync(path.join(__dirname, 'certificates', 'localhost.pem'), certPath);

    env.CERT_KEY_PATH = certKeyPath;
    env.CERT_PATH = certPath;
  }

  const proc = fork(path.join(__dirname, workerScript), [port], {
    env,
    execArgv: [],
  });

  proc.on('exit', (code) => {
    console.log(`Worker auf Port ${port} beendet mit Code ${code}`);
  });

  return proc;
}

function start() {
  currentProcess = startWorker(WORKER_PORTS[currentPortIndex]);
  setInterval(monitorMemory, 10000);
}

start();
