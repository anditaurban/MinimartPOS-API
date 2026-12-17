import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
const DB_HOST = process.env.DB_HOST || fileEnv.DB_HOST || '127.0.0.1';
const DB_PORT = process.env.DB_PORT || fileEnv.DB_PORT || '3306';
const DB_USER = process.env.DB_USER || fileEnv.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD ?? fileEnv.DB_PASSWORD ?? '';
const DB_NAME = process.env.DB_NAME || fileEnv.DB_NAME || 'minimart_pos';

function resolveMysqlBin() {
  if (process.env.MYSQL_BIN) return process.env.MYSQL_BIN;
  const xamppMysql = 'C:\\xampp\\mysql\\bin\\mysql.exe';
  if (process.platform === 'win32' && fs.existsSync(xamppMysql)) {
    return xamppMysql;
  }
  return 'mysql';
}

function runMysql(sql, dbName = null) {
  const bin = resolveMysqlBin();
  const args = [
    `-h${DB_HOST}`,
    `-P${DB_PORT}`,
    `-u${DB_USER}`,
    '--default-character-set=utf8mb4',
  ];
  if (DB_PASSWORD) args.push(`-p${DB_PASSWORD}`);
  if (dbName) args.push(dbName);

  const res = spawnSync(bin, args, {
    input: sql,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`mysql exited with code ${res.status}:\n${res.stderr || res.stdout}`);
  }
  return res.stdout;
}

function runSqlFile(filePath, dbName) {
  const sql = fs.readFileSync(filePath, 'utf8');
  return runMysql(sql, dbName);
}

const action = process.argv[2];
const migrationFile = path.join(rootDir, 'database/migrations/001_init_schema.sql');
const seedFile = path.join(rootDir, 'database/seeds/001_seed_data.sql');
const verifyFile = path.join(rootDir, 'database/scripts/verify_integrity.sql');

try {
  if (action === 'migrate') {
    runMysql(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    runSqlFile(migrationFile, DB_NAME);
    console.log(`[OK] Migrated schema into database '${DB_NAME}'.`);
  } else if (action === 'seed') {
    runSqlFile(seedFile, DB_NAME);
    console.log(`[OK] Seeded dummy data into database '${DB_NAME}'.`);
  } else if (action === 'reset') {
    runMysql(
      `DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    runSqlFile(migrationFile, DB_NAME);
    runSqlFile(seedFile, DB_NAME);
    console.log(`[OK] Reset, migrated, and seeded database '${DB_NAME}'.`);
  } else if (action === 'verify') {
    const out = runSqlFile(verifyFile, DB_NAME);
    console.log(out);
    console.log(`[OK] Integrity verification passed on '${DB_NAME}'.`);
  } else {
    console.error('Usage: node database/scripts/run-sql.mjs <migrate|seed|reset|verify>');
    process.exit(1);
  }
} catch (err) {
  console.error('[ERROR]', err.message);
  process.exit(1);
}
