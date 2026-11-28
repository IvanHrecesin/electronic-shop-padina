import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { loadEnvFile } from '../src/config/env';

/**
 * Applies all migrations to the isolated test database and runs the (idempotent) base seed.
 * Non-destructive: tests create uniquely named records, so the database never needs a reset.
 */
export default function setup() {
  loadEnvFile();
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL must be set for e2e tests');
  if (!/_test\b|_test\?/.test(url)) throw new Error('TEST_DATABASE_URL must point to a database whose name ends with _test');
  const root = resolve(__dirname, '..', '..');
  const env = { ...process.env, DATABASE_URL: url, NODE_ENV: 'test' };
  execSync('npx prisma migrate deploy', { cwd: root, env, stdio: 'inherit' });
  execSync('npx tsx prisma/seed.ts', { cwd: root, env, stdio: 'inherit' });
}
