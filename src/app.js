 const express = require('express'),
  cluster = require('express-cluster'),
  cookieParser = require('cookie-parser'),
  rateLimit = require('express-rate-limit'),
  log = require('./logger'),
  bodyParser = require('body-parser'),
  envVariables = require('./envVariables'),
  port = envVariables.port,
  threads = envVariables.threads;

// Replaces morgan: 2xx/3xx at info (off in prod), 4xx warn, 5xx error, one JSON line each.
const accessLog = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (res.locals && res.locals.logged) return; // handler already logged this failure
    const status = res.statusCode;
    const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
    log[level]('http_request', 'request finished', {
      request_id: req.get('x-request-id'),
      step: req.method + ' ' + String(req.originalUrl || '').split('?')[0].slice(0, 100),
      status: status,
      outcome: status >= 500 ? 'error' : status >= 400 ? 'rejected' : 'success',
      duration_ms: Date.now() - start,
    });
  });
  next();
};

const createAppServer = () => {
  const app = express();
  const allowedOrigins = envVariables.allowedOrigins || [];
  const telemetryLimiter = rateLimit({
    windowMs: envVariables.rateLimitWindowMs,
    max: envVariables.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        id: 'api.observability',
        params: { err: 'Too many requests' },
        responseCode: 'RATE_LIMITED'
      });
    }
  });
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const isOriginAllowed = !origin || allowedOrigins.includes(origin);

    if (origin && isOriginAllowed) {
      res.header('Access-Control-Allow-Origin', origin);
      res.header('Vary', 'Origin');
      res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.header(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, cid, user-id, x-auth, Cache-Control, X-Requested-With, datatype'
      );
    }

    if (req.method === 'OPTIONS') {
      if (!isOriginAllowed) {
        return res.sendStatus(403);
      }
      return res.sendStatus(200);
    }

    return next();
  })
  app.use(bodyParser.json({ limit: '5mb' }));
  app.use(accessLog);
  app.use(express.json());
  app.use(bodyParser.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use('/observability-service/action/data/v3/telemetry', telemetryLimiter);
  app.use('/observability-service', require('./routes'));
  module.exports = app;
  return app;
}

/*if (process.env.node_env !== 'test') {
  cluster((worker) => {
    const app = createAppServer();
    return app.listen(port, () => log.info('service_started', 'listening', { port: Number(port) }));
  }, { count: threads });
} else {*/
  const app = createAppServer();
  app.listen(port, () => log.info('service_started', 'listening', { port: Number(port) }));
//}

process.on('unhandledRejection', (err) => log.error('unhandled_rejection', 'unhandled promise rejection', Object.assign({ outcome: 'error' }, log.errorFields(err))));
