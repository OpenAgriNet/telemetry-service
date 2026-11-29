const expect = require('chai').expect;

describe('logger', () => {
    let lines, write;
    const load = (level) => {
        process.env.LOG_LEVEL = level || '';
        delete require.cache[require.resolve('../logger')];
        return require('../logger');
    };
    beforeEach(() => {
        lines = [];
        write = process.stdout.write;
        process.stdout.write = (s) => { lines.push(s); return true; };
    });
    afterEach(() => { process.stdout.write = write; delete process.env.LOG_LEVEL; });

    it('defaults to warning: info dropped, warn/error are one JSON line each', () => {
        const log = load();
        log.info('http_request', 'request finished', { status: 200 });
        log.error('telemetry_store_failed', 'telemetry batch not stored',
            log.errorFields(new Error('invalid input "9876500000" at 12')));
        process.stdout.write = write;
        expect(lines).to.have.length(1);
        const rec = JSON.parse(lines[0]);
        expect(rec).to.include({ level: 'error', service: 'telemetry-service', event: 'telemetry_store_failed', error_type: 'Error' });
        expect(rec.fingerprint).to.equal('invalid input <s> at <n>');
        expect(lines[0]).to.not.match(/\d{10}/);
    });

    it('LOG_LEVEL=info keeps info lines', () => {
        const log = load('info');
        log.info('http_request', 'request finished', { status: 200 });
        process.stdout.write = write;
        expect(lines).to.have.length(1);
    });
});
