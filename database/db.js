const { AsyncLocalStorage } = require('async_hooks');
const { Pool, types } = require('pg');

// Parse INT8 (COUNT/SUM) and NUMERIC as JavaScript numbers, keep DATE as 'YYYY-MM-DD'
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1082, (val) => val);

const txStorage = new AsyncLocalStorage();
let pool = null;

function buildPoolConfig() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'Thiếu biến môi trường DATABASE_URL! Hãy tạo file .env (xem .env.example) và dán Connection String PostgreSQL từ Neon.'
    );
  }

  const isLocalHost =
    /localhost|127\.0\.0\.1/i.test(connectionString) && !/sslmode=require/i.test(connectionString);

  return {
    connectionString,
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
  };
}

function getPool() {
  if (!pool) {
    pool = new Pool(buildPoolConfig());
    pool.on('error', (err) => {
      console.error('❌ Lỗi kết nối nền PostgreSQL Pool:', err.message);
    });
  }
  return pool;
}

/**
 * Chuyển placeholder dạng ? (ngoài chuỗi '...' và "... ") sang $1, $2, ... của PostgreSQL
 */
function convertPlaceholders(sql) {
  let index = 0;
  let inSingle = false;
  let inDouble = false;
  let out = '';

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      out += ch;
      if (inSingle && sql[i + 1] === "'") {
        out += sql[++i];
      } else {
        inSingle = !inSingle;
      }
    } else if (ch === '"' && !inSingle) {
      out += ch;
      if (inDouble && sql[i + 1] === '"') {
        out += sql[++i];
      } else {
        inDouble = !inDouble;
      }
    } else if (ch === '?' && !inSingle && !inDouble) {
      index += 1;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function getExecutor() {
  return txStorage.getStore() || getPool();
}

const query = async (sql, params = []) => {
  const executor = getExecutor();
  const res = await executor.query(convertPlaceholders(sql), params);
  return res.rows;
};

const get = async (sql, params = []) => {
  const rows = await query(sql, params);
  return rows[0] || undefined;
};

const run = async (sql, params = []) => {
  const executor = getExecutor();
  const res = await executor.query(convertPlaceholders(sql), params);
  return {
    rows: res.rows,
    firstRow: res.rows[0] || null,
    rowCount: res.rowCount,
    changes: res.rowCount
  };
};

const exec = async (sql) => {
  const executor = getExecutor();
  await executor.query(sql);
};

const withTransaction = async (fn) => {
  const existingClient = txStorage.getStore();
  if (existingClient) {
    return fn(existingClient);
  }
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await txStorage.run(client, () => fn(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

const isUniqueViolation = (err) => err?.code === '23505';

module.exports = {
  getPool,
  query,
  get,
  run,
  exec,
  withTransaction,
  isUniqueViolation
};
