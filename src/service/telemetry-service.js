const uuidv1 = require('uuid/v1'),
    request = require('request'),
    DispatcherClass = require('../dispatcher/dispatcher').Dispatcher,
    config = require('../envVariables');

// TODO: Make this efficient. Implementation to be similar to typesafe config. Right now one configuration holds 
// together all supported transport configurations

class TelemetryService {
    constructor(Dispatcher, config) {
        this.config = config;
        this.dispatcher = this.config.localStorageEnabled === 'true' ? new Dispatcher(config) : undefined;
    }
    dispatch(req, res) {
        console.log("dispatch-----");
        const message = req.body;
        const validationError = this.validateTelemetryPayload(message);
        if (validationError) {
            return this.sendError(res, {
                id: 'api.observability',
                params: { err: validationError },
                responseCode: 'BAD_REQUEST',
                statusCode: 400
            });
        }
        message.did = req.get('x-device-id');
        message.channel = req.get('x-channel-id');
        message.pid = req.get('x-app-id');
        if (!message.mid) message.mid = uuidv1();
        message.syncts = new Date().getTime();
        const data = JSON.stringify(message);
        if (this.config.localStorageEnabled === 'true' || this.config.telemetryProxyEnabled === 'true') {
            if (this.config.localStorageEnabled === 'true' && this.config.telemetryProxyEnabled !== 'true') {
                // Store locally and respond back with proper status code
                this.dispatcher.dispatch(message.mid, data, this.getRequestCallBack(req, res));
            } else if (this.config.localStorageEnabled === 'true' && this.config.telemetryProxyEnabled === 'true') {
                // Store locally and proxy to the specified URL. If the proxy fails ignore the error as the local storage is successful. Do a sync later
                try {
                    const options = this.getProxyRequestObj(req, data);
                    request.post(options, (err, data) => {
                        if (err) console.error('Proxy failed:', err);
                        else console.log('Proxy successful!  Server responded with:', data.body);
                    });
                } catch (err) {
                    console.error('Proxy configuration blocked:', err.message);
                }
                this.dispatcher.dispatch(message.mid, data, this.getRequestCallBack(req, res));
            } else if (this.config.localStorageEnabled !== 'true' && this.config.telemetryProxyEnabled === 'true') {
                // Just proxy
                try {
                    const options = this.getProxyRequestObj(req, data);
                    request.post(options, this.getRequestCallBack(req, res));
                } catch (err) {
                    this.sendError(res, { id: 'api.observability', params: { err: err.message } });
                }
            }
        } else {
            this.sendError(res, { id: 'api.observability ', params: { err: 'Configuration error' } });
        }
    }
    health(req, res) {
        if (this.config.localStorageEnabled === 'true') {
            this.dispatcher.health((healthy) => {
                if (healthy)
                    this.sendSuccess(res, { id: 'api.health' });
                else
                    this.sendError(res, { id: 'api.health', params: { err: 'Telemetry API is unhealthy' } });
            })
        } else if (this.config.telemetryProxyEnabled === 'true') {
            this.sendSuccess(res, { id: 'api.health' });
        } else {
            this.sendError(res, { id: 'api.health', params: { err: 'Configuration error' } });
        }
    }
    validateTelemetryPayload(message) {
        if (!message || typeof message !== 'object' || Array.isArray(message)) {
            return 'Invalid payload: must be a JSON object';
        }

        if (!Array.isArray(message.events)) {
            return 'Invalid payload: events array required';
        }

        return null;
    }
    getRequestCallBack(req, res) {
        return (err, data) => {
            if (err) {
                console.error('Dispatch error:', err);
                this.sendError(res, { id: 'api.observability', params: { err: 'Internal server error' } });
            }
            else {
                this.sendSuccess(res, { id: 'api.observability' });
            }
        }
    }
    sendError(res, options) {
        const resObj = {
            id: options.id,
            ver: options.ver || '1.0',
            ets: new Date().getTime(),
            params: options.params || {},
            responseCode: options.responseCode || 'SERVER_ERROR'
        }
        res.status(options.statusCode || 500);
        res.json(resObj);
    }
    sendSuccess(res, options) {
        const resObj = {
            id: options.id,
            ver: options.ver || '1.0',
            ets: new Date().getTime(),
            params: options.params || {},
            responseCode: options.responseCode || 'SUCCESS'
        }
        res.status(200);
        res.json(resObj);
    }
    getProxyRequestObj(req, data) {
        const proxyUrl = new URL(this.config.proxyURL);
        const allowedHosts = this.config.proxyAllowedHosts || [];

        if (!['http:', 'https:'].includes(proxyUrl.protocol)) {
            throw new Error('Invalid proxy URL protocol');
        }

        if (!allowedHosts.length || !allowedHosts.includes(proxyUrl.hostname)) {
            throw new Error('Proxy URL host not in allowlist');
        }

        const headers = { 'authorization': 'Bearer ' + config.proxyAuthKey };
        if (req.get('content-type')) headers['content-type'] = req.get('content-type');
        if (req.get('content-encoding')) headers['content-encoding'] = req.get('content-encoding');
        return {
            url: proxyUrl.toString(),
            headers: headers,
            body: data,
            followRedirect: false
        };
    }
    telemetryServiceHealth(req, res) {
        this.sendSuccess(res, { id: 'observability.api.service.health', responseCode: 'Ok' });
    }
}

module.exports = new TelemetryService(DispatcherClass, config);
