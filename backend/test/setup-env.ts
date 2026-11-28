import { loadEnvFile } from '../src/config/env';

// Every e2e test talks to the isolated test database - never to the development database.
loadEnvFile();
if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL must be set for e2e tests');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = 'test';
