const sinon = require('sinon');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const middlewarePath = './../../middleware/auth';
const envPath = './../../envVariables';

describe('auth middleware', () => {
  let req;
  let res;
  let next;
  let rsaPrivateKey;
  let rsaPublicKey;
  let tempPublicKeyPath;

  before(() => {
    const keyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    rsaPrivateKey = keyPair.privateKey.export({ type: 'pkcs1', format: 'pem' });
    rsaPublicKey = keyPair.publicKey.export({ type: 'pkcs1', format: 'pem' });
    tempPublicKeyPath = path.join(os.tmpdir(), `telemetry-rsa-pub-${Date.now()}.pem`);
    fs.writeFileSync(tempPublicKeyPath, rsaPublicKey, 'utf8');
  });

  beforeEach(() => {
    delete require.cache[require.resolve(envPath)];
    delete require.cache[require.resolve(middlewarePath)];
    req = { get: sinon.stub().returns('') };
    res = {
      status: sinon.stub().returnsThis(),
      json: sinon.stub()
    };
    next = sinon.spy();
  });

  it('should return 401 when no jwt secret is configured', () => {
    process.env.telemetry_jwt_secret = '';
    process.env.telemetry_service_auth_key = '';
    process.env.telemetry_proxy_auth_key = '';
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledWith(res.status, 401);
    sinon.assert.calledWith(res.json, {
      id: 'api.observability',
      params: { err: 'Unauthorized' },
      responseCode: 'UNAUTHORIZED'
    });
    sinon.assert.notCalled(next);
  });

  it('should return 401 when authorization header is missing bearer token', () => {
    process.env.telemetry_jwt_secret = 'jwt-secret';
    req.get = sinon.stub().returns('');
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledWith(res.status, 401);
    sinon.assert.notCalled(next);
  });

  it('should return 401 when token signature is invalid', () => {
    process.env.telemetry_jwt_secret = 'jwt-secret';
    const invalidToken = jwt.sign({ sub: 'user-1' }, 'another-secret', { expiresIn: '1h' });
    req.get = sinon.stub().returns(`Bearer ${invalidToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledWith(res.status, 401);
    sinon.assert.notCalled(next);
  });

  it('should return 401 when token is expired', () => {
    process.env.telemetry_jwt_secret = 'jwt-secret';
    const expiredToken = jwt.sign({ sub: 'user-1' }, 'jwt-secret', { expiresIn: -10 });
    req.get = sinon.stub().returns(`Bearer ${expiredToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledWith(res.status, 401);
    sinon.assert.notCalled(next);
  });

  it('should call next when token is valid', () => {
    process.env.telemetry_jwt_secret = 'jwt-secret';
    const validToken = jwt.sign({ sub: 'user-1' }, 'jwt-secret', { expiresIn: '1h' });
    req.get = sinon.stub().returns(`Bearer ${validToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledOnce(next);
    sinon.assert.notCalled(res.status);
  });

  it('should validate with fallback service auth key when jwt secret is not set', () => {
    delete process.env.telemetry_jwt_secret;
    process.env.telemetry_service_auth_key = 'service-secret';
    const validToken = jwt.sign({ sub: 'user-1' }, 'service-secret', { expiresIn: '1h' });
    req.get = sinon.stub().returns(`Bearer ${validToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledOnce(next);
  });

  it('should validate RS256 token with configured public key', () => {
    delete process.env.telemetry_jwt_secret;
    process.env.telemetry_jwt_public_key = rsaPublicKey;
    const validToken = jwt.sign({ sub: 'user-1' }, rsaPrivateKey, { algorithm: 'RS256', expiresIn: '1h' });
    req.get = sinon.stub().returns(`Bearer ${validToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledOnce(next);
    sinon.assert.notCalled(res.status);
  });

  it('should reject RS256 token when public key is missing', () => {
    delete process.env.telemetry_jwt_secret;
    delete process.env.telemetry_jwt_public_key;
    const validToken = jwt.sign({ sub: 'user-1' }, rsaPrivateKey, { algorithm: 'RS256', expiresIn: '1h' });
    req.get = sinon.stub().returns(`Bearer ${validToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledWith(res.status, 401);
    sinon.assert.notCalled(next);
  });

  it('should validate RS256 token when public key env contains file path', () => {
    delete process.env.telemetry_jwt_secret;
    process.env.telemetry_jwt_public_key = tempPublicKeyPath;
    const validToken = jwt.sign({ sub: 'user-1' }, rsaPrivateKey, { algorithm: 'RS256', expiresIn: '1h' });
    req.get = sinon.stub().returns(`Bearer ${validToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledOnce(next);
    sinon.assert.notCalled(res.status);
  });

  afterEach(() => {
    delete process.env.telemetry_jwt_secret;
    delete process.env.telemetry_jwt_public_key;
    delete process.env.telemetry_service_auth_key;
    delete process.env.telemetry_proxy_auth_key;
    delete process.env.telemetry_jwt_issuer;
    delete process.env.telemetry_jwt_audience;
  });

  after(() => {
    if (fs.existsSync(tempPublicKeyPath)) {
      fs.unlinkSync(tempPublicKeyPath);
    }
  });
});
