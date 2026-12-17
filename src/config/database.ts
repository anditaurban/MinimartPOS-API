import mysql, { type Pool, type PoolConnection, type PoolOptions } from 'mysql2/promise';
import { env } from './env.js';

function buildPoolOptions(): PoolOptions {
  if (env.databaseUrl) {
    const url = new URL(env.databaseUrl);
    return {
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, ''),
      timezone: env.db.timezone,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
      dateStrings: false,
      allowPublicKeyRetrieval: true,
    };
  }

  return {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    timezone: env.db.timezone,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: true,
    dateStrings: false,
    allowPublicKeyRetrieval: true,
  };
}

export const pool: Pool = mysql.createPool(buildPoolOptions());

export type DbExecutor = Pool | PoolConnection;

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
