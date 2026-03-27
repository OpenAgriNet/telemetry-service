 const express = require('express'),
  cluster = require('express-cluster'),
  cookieParser = require('cookie-parser'),
  rateLimit = require('express-rate-limit'),
  logger = require('morgan'),
  bodyParser = require('body-parser'),
  envVariables = require('./envVariables'),
  port = envVariables.port,
  threads = envVariables.threads;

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
  app.use(logger('dev'));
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
    return app.listen(port, () => console.log(`telemetry services cluster is running on port ${port} with ${process.pid} pid`));
  }, { count: threads });
} else {*/
  const app = createAppServer();
  app.listen(port, () => console.log(`telemetry services is running in test env on port ${port} with ${process.pid} pid`));
//}
