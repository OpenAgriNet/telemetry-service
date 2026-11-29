const winston = require('winston');
require('winston-daily-rotate-file');
const log = require('../logger');
require('./kafka-dispatcher');
require('./cassandra-dispatcher');
require('./postgres-dispatcher');


//require("winston-postgresql").PostgreSQL;

const defaultFileOptions = {
    filename: 'dispatcher-%DATE%.log',
    datePattern: 'YYYY-MM-DD',
    maxSize: '100m',
    maxFiles: '100',
    zippedArchive: true,
    json: true
}

class Dispatcher {
    constructor(options) {
        if (!options) throw new Error('Dispatcher options are required');
        this.options = options;

        this.logger = new (winston.Logger)();
        this.options = options;
        if (this.options.dispatcher == 'kafka') {
            this.logger.add(winston.transports.Kafka, this.options);
            log.info('dispatcher_ready', 'Kafka transport enabled', { step: 'kafka' });
        } else if (this.options.dispatcher == 'file') {
            const config = Object.assign(defaultFileOptions, this.options);
            this.logger.add(winston.transports.DailyRotateFile, config);
            log.info('dispatcher_ready', 'File transport enabled', { step: 'file' });
        } else if (this.options.dispatcher === 'cassandra') {
            this.logger.add(winston.transports.Cassandra, this.options);
            log.info('dispatcher_ready', 'Cassandra transport enabled', { step: 'cassandra' });
        }
        else if (this.options.dispatcher === 'postgres') {
            this.logger.add(winston.transports.PostgresDB, this.options);
            log.info('dispatcher_ready', 'PostgreSQL transport enabled', { step: 'postgresql' });
        }
        else { // Log to console
            this.options.dispatcher = 'console'
            const config = Object.assign({ json: true, stringify: (obj) => JSON.stringify(obj) }, this.options);
            this.logger.add(winston.transports.Console, config);
            log.info('dispatcher_ready', 'Console transport enabled', { step: 'console' });
        }

    }

    dispatch(mid, message, callback) {
        this.logger.log('info', message, { mid: mid }, callback);
    }

    health(callback) {
        if (this.options.dispatcher === 'kafka') {
            this.logger.transports['kafka'].health(callback);
        } else if (this.options.dispatcher === 'console') {
            callback(true)
        } else { // need to add health method for file/cassandra
            callback(false)
        }
    }
}

module.exports = { Dispatcher };
