const sinon = require('sinon');
const jwt = require('jsonwebtoken');
const middlewarePath = './../../middleware/auth';
 

describe('auth middleware', () => {
  let req;
  let res;
  let next;
  beforeEach(() => {
    delete require.cache[require.resolve(middlewarePath)];
    req = { get: sinon.stub().returns('') };
    res = {
      status: sinon.stub().returnsThis(),
      json: sinon.stub()
    };
    next = sinon.spy();
  });

  it('should return 401 when authorization header is missing bearer token', () => {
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

  it('should return 401 when bearer token value is empty', () => {
    req.get = sinon.stub().returns('');
    req.get = sinon.stub().returns('Bearer ');
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledWith(res.status, 401);
    sinon.assert.notCalled(next);
  });

  it('should call next when bearer token is present', () => {
    const validToken = jwt.sign({ sub: 'user-1' }, 'any-secret', { expiresIn: '1h' });
    req.get = sinon.stub().returns(`Bearer ${validToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledOnce(next);
    sinon.assert.notCalled(res.status);
  });

  it('should call next for any bearer token string', () => {
    const validToken = jwt.sign({ sub: 'user-1' }, 'different-secret', { expiresIn: -10 });
    req.get = sinon.stub().returns(`Bearer ${validToken}`);
    const authMiddleware = require(middlewarePath);

    authMiddleware(req, res, next);

    sinon.assert.calledOnce(next);
    sinon.assert.notCalled(res.status);
  });

  afterEach(() => {
    delete process.env.telemetry_auth_debug;
  });
});
