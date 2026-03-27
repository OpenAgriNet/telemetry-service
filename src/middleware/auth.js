const jwt = require('jsonwebtoken');
const config = require('../envVariables');

const debugAuth = String(process.env.telemetry_auth_debug || 'false').toLowerCase() === 'true';
const logAuthDebug = (message, details) => {
  if (!debugAuth) return;
  if (details) {
    console.log(`[auth] ${message}`, details);
    return;
  }
  console.log(`[auth] ${message}`);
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
  const decoded = jwt.decode(token, { complete: true });
  const tokenAlg = decoded && decoded.header && decoded.header.alg;
  const verifyOptions = {};
  let verificationKey;

  if (config.jwtIssuer) verifyOptions.issuer = config.jwtIssuer;
  if (config.jwtAudience) verifyOptions.audience = config.jwtAudience;
  if (tokenAlg) verifyOptions.algorithms = [tokenAlg];

  // For RS/ES algorithms, verify using public key. For HS, use shared secret.
  if (tokenAlg && (tokenAlg.startsWith('RS') || tokenAlg.startsWith('ES'))) {
    verificationKey = config.jwtPublicKey;
    logAuthDebug('Using asymmetric key verification', { algorithm: tokenAlg, hasPublicKey: !!verificationKey });
  } else {
    verificationKey = config.jwtSecret || config.serviceAuthKey;
    logAuthDebug('Using shared secret verification', { algorithm: tokenAlg || 'unknown', hasSecret: !!verificationKey });
  }

  if (!verificationKey) {
    logAuthDebug('Rejected request: verification key not configured', { algorithm: tokenAlg || 'unknown' });
    return unauthorized(res);
  }

  try {
    req.user = jwt.verify(token, verificationKey, verifyOptions);
    logAuthDebug('JWT verification successful', { algorithm: tokenAlg || 'unknown' });
    return next();
  } catch (err) {
    logAuthDebug('JWT verification failed', {
      algorithm: tokenAlg || 'unknown',
      errorName: err && err.name,
      errorMessage: err && err.message
    });
    return unauthorized(res);
  }
};
