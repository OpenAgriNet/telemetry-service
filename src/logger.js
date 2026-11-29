// Service logs: one JSON object per line on stdout. Never pass request bodies,
// telemetry payloads or SQL parameters here; those go to the dispatcher only.
const LEVELS = { debug: 10, info: 20, warn: 30, warning: 30, error: 40 };
const threshold = LEVELS[String(process.env.LOG_LEVEL || 'warning').toLowerCase()] || LEVELS.warn;
const SERVICE = 'telemetry-service';
const ENV = process.env.APP_ENV || 'unknown';

// Normalised error text for grouping: quoted values, urls, uuids and digits collapsed.
const fingerprint = (text) => String(text || '')
    .replace(/"[^"]*"|'[^']*'/g, '<s>')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<url>')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
    .replace(/\d+/g, '<n>')
    .slice(0, 200);

// Error fields only: class/code, normalised message, stack frames without the message line.
const errorFields = (err) => {
    if (!err) return {};
    const frames = String(err.stack || '').split('\n').slice(1, 8).map((s) => s.trim()).filter(Boolean);
    const out = {
        error_type: err.code || err.name || typeof err,
        fingerprint: fingerprint(err.message || err),
    };
    if (frames.length) out.stack = frames.join(' | ');
    return out;
};

const write = (level, event, msg, fields) => {
    if (LEVELS[level] < threshold) return;
    const line = Object.assign({
        ts: new Date().toISOString(),
        level: level,
        service: SERVICE,
        env: ENV,
        event: event,
        msg: msg,
    }, fields || {});
    process.stdout.write(JSON.stringify(line) + '\n');
};

module.exports = {
    debug: (event, msg, fields) => write('debug', event, msg, fields),
    info: (event, msg, fields) => write('info', event, msg, fields),
    warn: (event, msg, fields) => write('warn', event, msg, fields),
    error: (event, msg, fields) => write('error', event, msg, fields),
    errorFields: errorFields,
    fingerprint: fingerprint,
};
