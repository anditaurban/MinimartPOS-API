import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

function loadEnv() {
  const envPath = path.join(rootDir, '.env');
  const fallbackPath = path.join(rootDir, '.env.example');
  const target = fs.existsSync(envPath) ? envPath : fallbackPath;
  if (!fs.existsSync(target)) return {};
  const result = {};
  for (const line of fs.readFileSync(target, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    result[key] = val;
  }
  return result;
}

const fileEnv = loadEnv();
const DATABASE_URL = process.env.DATABASE_URL || fileEnv.DATABASE_URL || '';
const DB_HOST = process.env.DB_HOST || fileEnv.DB_HOST || '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT || fileEnv.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || fileEnv.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD ?? fileEnv.DB_PASSWORD ?? '';
const DB_NAME = process.env.DB_NAME || fileEnv.DB_NAME || 'minimart_pos';

async function getConnection(withDatabase = true) {
  if (DATABASE_URL) {
    const url = new URL(DATABASE_URL);
    return mysql.createConnection({
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: withDatabase ? url.pathname.replace(/^\//, '') : undefined,
      multipleStatements: true,
      allowPublicKeyRetrieval: true,
    });
  }

  return mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: withDatabase ? DB_NAME : undefined,
    multipleStatements: true,
  });
}

async function runSqlFile(filePath, withDatabase = true) {
  const sql = fs.readFileSync(filePath, 'utf8');
  const conn = await getConnection(withDatabase);
  try {
    const [results] = await conn.query(sql);
    return results;
  } finally {
    await conn.end();
  }
}

const action = process.argv[2];
const migrationFile = path.join(rootDir, 'database/migrations/001_init_schema.sql');
const seedFile = path.join(rootDir, 'database/seeds/001_seed_data.sql');
const verifyFile = path.join(rootDir, 'database/scripts/verify_integrity.sql');

try {
  if (action === 'migrate') {
    const conn = await getConnection(false);
    try {
      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
      );
    } finally {
      await conn.end();
    }
    await runSqlFile(migrationFile, true);
    console.log(`[OK] Migrated schema into database '${DB_NAME}'.`);
  } else if (action === 'seed') {
    await runSqlFile(seedFile, true);
    console.log(`[OK] Seeded dummy data into database '${DB_NAME}'.`);
  } else if (action === 'reset') {
    const conn = await getConnection(false);
    try {
      await conn.query(
        `DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
      );
    } finally {
      await conn.end();
    }
    await runSqlFile(migrationFile, true);
    await runSqlFile(seedFile, true);
    console.log(`[OK] Reset, migrated, and seeded database '${DB_NAME}'.`);
  } else if (action === 'verify') {
    const results = await runSqlFile(verifyFile, true);
    if (Array.isArray(results)) {
      for (const rs of results) {
        if (Array.isArray(rs) && rs.length > 0) {
          console.table(rs);
        }
      }
    }
    console.log(`[OK] Integrity verification passed on '${DB_NAME}'.`);
  } else {
    console.error('Usage: node database/scripts/run-sql.mjs <migrate|seed|reset|verify>');
    process.exit(1);
  }
} catch (err) {
  console.error('[ERROR]', err.message);
  process.exit(1);
}
