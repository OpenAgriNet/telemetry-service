const log = require('../logger');
const debugAuth = String(process.env.telemetry_auth_debug || 'false').toLowerCase() === 'true';
const logAuthDebug = (message) => {
  if (debugAuth) log.debug('auth_debug', message, { step: 'auth' });
};

const unauthorized = (res) => res.status(401).json({
  id: 'api.observability',
  params: { err: 'Unauthorized' },
  responseCode: 'UNAUTHORIZED'
});

module.exports = (req, res, next) => {
  const authHeader = req.get('Authorization') || '';

  if (!authHeader.startsWith('Bearer ')) {
    logAuthDebug('Rejected request: missing/invalid Authorization header format');
    return unauthorized(res);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    logAuthDebug('Rejected request: bearer token missing');
    return unauthorized(res);
  }

  logAuthDebug('Bearer token present; allowing request without verification');
  return next();
};
