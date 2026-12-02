// Starts the real backend for e2e on a fresh `sport_e2e` database (never sport_dev).
// Used as Playwright's webServer command, so every run starts from the same seeded shop.
import { execFileSync, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import pg from 'pg';

const backend = resolve(process.env.BACKEND_DIR ?? '../sport-backend');
const admin = process.env.E2E_PG_ADMIN_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres';
const dbUrl = process.env.E2E_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/sport_e2e';
const port = process.env.E2E_API_PORT ?? '3100';
const pilotBranch = process.env.E2E_PICKUP_PILOT_BRANCH_ID ?? '';

const adminTarget = new URL(admin);
const testTarget = new URL(dbUrl);
const isLocalPostgres = (url) => ['postgres:', 'postgresql:'].includes(url.protocol)
  && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  && url.search === '';
if (!isLocalPostgres(adminTarget) || !isLocalPostgres(testTarget)
  || adminTarget.hostname !== testTarget.hostname
  || (adminTarget.port || '5432') !== (testTarget.port || '5432')
  || adminTarget.pathname !== '/postgres' || testTarget.pathname !== '/sport_e2e') {
  throw new Error('E2E requires the postgres and sport_e2e databases on the same loopback PostgreSQL server, without URL options.');
}

const client = new pg.Client({ connectionString: admin });
await client.connect();
try {
  await client.query('drop database if exists sport_e2e with (force)');
  await client.query('create database sport_e2e');
} finally {
  await client.end();
}

const env = {
  ...process.env,
  NODE_ENV: 'development',
  DATABASE_URL: dbUrl,
  DATABASE_SSL: 'false',
  COOKIE_SECRET: 'e2e-cookie-secret-0123456789abcdef0123',
  CORS_ORIGINS: 'http://localhost:4173',
  AUTH_TEST_MODE: 'true',
  PORT: port,
  PUBLIC_API_URL: `http://localhost:${port}`,
  LOG_LEVEL: 'warn',
  PAYMENT_METHODS_CASH_ONLY: pilotBranch ? 'true' : 'false',
  PICKUP_PILOT_BRANCH_ID: pilotBranch,
  ...(pilotBranch ? { JOBS_ENABLED: 'true' } : {}),
  PAYWAY_MERCHANT_ID: '',
  PAYWAY_API_KEY: '',
  BAKONG_TOKEN: '',
  BAKONG_ACCOUNT_ID: '',
  BAKONG_MERCHANT_NAME: '',
  TELEGRAM_BOT_TOKEN: '',
  RESEND_API_KEY: '',
};
for (const step of ['src/db/migrate.ts', 'src/db/seed/run.ts', 'src/db/seed/importCatalog.ts']) {
  execFileSync(process.execPath, ['--import', 'tsx', step], { cwd: backend, env, stdio: 'inherit' });
}
const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
try {
  await db.query(`update settings set value = '{"aba_khqr":true,"card":true,"acleda":false,"wing":false,"cash_on_pickup":true}' where key = 'payment_methods_enabled'`);
} finally {
  await db.end();
}

const server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], { cwd: backend, env, stdio: 'inherit' });
const stop = () => server.kill('SIGTERM');
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
server.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on('exit', (code) => { process.exitCode = code ?? 1; });
