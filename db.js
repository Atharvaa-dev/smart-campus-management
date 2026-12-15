const mysql = require('mysql2/promise');
const config = require('./config');

function createMySqlPool() {
  const ca = process.env.MYSQL_SSL_CA;
  return mysql.createPool({
    host: config.MYSQL_HOST,
    port: config.MYSQL_PORT,
    database: config.MYSQL_DATABASE,
    user: config.MYSQL_USER,
    password: config.MYSQL_PASSWORD,
    ssl: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
      ...(ca ? { ca } : {}),
    },
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: false,
  });
}

function normalizeTiDbError(error) {
  if (error?.details?.code && !error.code) {
    error.code = error.details.code;
  }
  return error;
}

function toMySql2Result(sql, result) {
  const statement = sql.trimStart().match(/^[A-Za-z]+/)?.[0]?.toUpperCase();
  if (['SELECT', 'SHOW', 'EXPLAIN', 'WITH'].includes(statement)) {
    return [result.rows || [], undefined];
  }

  return [{
    affectedRows: Number(result.rowsAffected || 0),
    insertId: Number(result.lastInsertId || 0),
  }, undefined];
}

function createTiDbPool() {
  const { connect } = require('@tidbcloud/serverless');
  const connectionOptions = {
    url: config.DATABASE_URL,
    fullResult: true,
    // The app's BIGINT IDs and counts are safely within JavaScript's integer range.
    decoders: {
      BIGINT: Number,
      'UNSIGNED BIGINT': Number,
    },
  };

  async function executeOn(connection, sql, params = []) {
    try {
      const result = await connection.execute(sql, params, { fullResult: true });
      return toMySql2Result(sql, result);
    } catch (error) {
      throw normalizeTiDbError(error);
    }
  }

  function createTransactionConnection() {
    const connection = connect(connectionOptions);
    let transaction;

    return {
      execute(sql, params) {
        return executeOn(transaction || connection, sql, params);
      },
      async beginTransaction() {
        transaction = await connection.begin();
      },
      async commit() {
        if (!transaction) return;
        await transaction.commit();
        transaction = undefined;
      },
      async rollback() {
        if (!transaction) return;
        await transaction.rollback();
        transaction = undefined;
      },
      release() {},
    };
  }

  return {
    execute(sql, params) {
      return executeOn(connect(connectionOptions), sql, params);
    },
    query(sql, params) {
      return executeOn(connect(connectionOptions), sql, params);
    },
    async getConnection() {
      return createTransactionConnection();
    },
    async end() {},
  };
}

module.exports = config.DATABASE_URL ? createTiDbPool() : createMySqlPool();
