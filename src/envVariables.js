const os = require('os');
const fs = require('fs');
const isTrue = (value) => String(value).toLowerCase() === 'true';
const toNumber = (value, defaultValue) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
};
const postgresSslEnabled = isTrue(process.env.postgres_ssl_enabled || 'false');
const postgresDebugEnabled = isTrue(process.env.postgres_debug || process.env.POSTGRES_DEBUG || 'false');
const resolveFileContent = (value) => {
    if (!value) return undefined;
    const normalized = value.replace(/\\n/g, '\n');

    try {
        if (fs.existsSync(normalized)) {
            return fs.readFileSync(normalized, 'utf8');
        }
    } catch (err) {
        return undefined;
    }

    return normalized;
};
const parseList = (value) => (value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
const resolveJwtPublicKey = (value) => {
    const resolved = resolveFileContent(value);
    if (!resolved) return undefined;
    return resolved;
};
const postgresSslCa = resolveFileContent(process.env.postgres_ssl_ca);
// Local debugging only: prints every query WITH its values (telemetry content). Never set postgres_debug in prod.
const postgresDebugLogger = postgresDebugEnabled ? console.log : undefined;

const envVariables = {
    level: process.env.telemetry_log_level || 'info',
    localStorageEnabled: process.env.telemetry_local_storage_enabled || 'true',
    telemetryProxyEnabled: process.env.telemetry_proxy_enabled,
    dispatcher: process.env.telemetry_local_storage_type || 'postgres',
    proxyURL: process.env.telemetry_proxy_url,
    proxyAllowedHosts: parseList(process.env.telemetry_proxy_allowed_hosts || process.env.PROXY_ALLOWED_HOSTS),
    proxyAuthKey: process.env.telemetry_proxy_auth_key,
    serviceAuthKey: process.env.telemetry_service_auth_key || process.env.telemetry_proxy_auth_key,
    jwtSecret: process.env.telemetry_jwt_secret || process.env.telemetry_service_auth_key || process.env.telemetry_proxy_auth_key,
    jwtPublicKey: resolveJwtPublicKey(process.env.telemetry_jwt_public_key),
    jwtIssuer: process.env.telemetry_jwt_issuer,
    jwtAudience: process.env.telemetry_jwt_audience,
    allowedOrigins: parseList(process.env.telemetry_allowed_origins || process.env.ALLOWED_ORIGINS),
    encodingType: process.env.telemetry_encoding_type,
    kafkaHost: process.env.telemetry_kafka_broker_list,
    topic: process.env.telemetry_kafka_topic,
    filename: process.env.telemetry_file_filename || 'telemetry-%DATE%.log',
    maxSize: process.env.telemetry_file_maxsize || '100m',
    maxFiles: process.env.telemetry_file_maxfiles || '100',
    partitionBy: process.env.telemetry_cassandra_partition_by || 'hour',
    keyspace: process.env.telemetry_cassandra_keyspace,
    contactPoints: (process.env.telemetry_cassandra_contactpoints || 'localhost').split(','),
    cassandraTtl: process.env.telemetry_cassandra_ttl,
    port: process.env.telemetry_service_port || 8181,
    threads: process.env.telemetry_service_threads || os.cpus().length,
    rateLimitWindowMs: toNumber(process.env.telemetry_rate_limit_window_ms, 15 * 60 * 1000),
    rateLimitMax: toNumber(process.env.telemetry_rate_limit_max, 1000),
    postgresUrl : process.env.postgres_url || 'postgresql://postgres:kenpath$1@localhost:5432/vistaar_telemetry',
    tableName: 'winston_logs',
    postgresOptions: postgresSslEnabled
        ? {
            debug: postgresDebugLogger,
            onnotice: () => {},
            ssl: {
                rejectUnauthorized: true,
                ca: postgresSslCa
            }
        }
        : { debug: postgresDebugLogger, onnotice: () => {} },
}
module.exports = envVariables;
