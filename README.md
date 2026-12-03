# nextjs-loadbalancer

A small Node.js master process that keeps a Next.js app running when it grows in
memory. It proxies all traffic to one Next.js worker, watches the worker's memory
use and hands over to a fresh worker before the old one becomes a problem.

## How it works

1. `server-master.js` starts a worker (`server-worker.js`, or `server-worker-dev.js`
   in development) and proxies HTTP and WebSocket requests to it (`http-proxy`).
2. It measures the worker's memory (`pidusage`). Above **400 MB** it starts a
   second worker on the other port (3001 / 3002).
3. Above **500 MB** it switches traffic to the new worker and sends the old one a
   `shutdown` message, so the app restarts without downtime.
4. With `NODE_ENV=develop` the master serves HTTPS with local certificates.

## Usage

Run it in the folder of a built Next.js app (`next build`):

```
npm install http-proxy pidusage next
node server-master.js --port 3000
```

Set `NODE_ENV=develop` for local HTTPS (expects `certificates/localhost.pem` and
`certificates/localhost-key.pem`). Worker ports and the memory limits are
constants at the top of `server-master.js`.

## Limitations

Experimental. It is a stop-gap for memory growth, not a replacement for fixing
the cause or for a real load balancer.
