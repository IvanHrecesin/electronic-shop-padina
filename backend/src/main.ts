import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { createApp } from './bootstrap';
import { env } from './config/env';

async function main() {
  const app = await createApp();
  app.enableShutdownHooks();
  const port = env().API_PORT;
  await app.listen(port);
  Logger.log(`API: http://localhost:${port}/api  |  Swagger: http://localhost:${port}/api/docs`, 'Bootstrap');
}

void main();
