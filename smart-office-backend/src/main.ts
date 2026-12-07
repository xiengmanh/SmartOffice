import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadEnvFile, readEnv } from './config/env';
import { runMigrations } from './database/migrate';

async function bootstrap() {
  loadEnvFile();
  const env = readEnv(); // dừng ngay nếu thiếu bí mật bắt buộc
  const logger = new Logger('Bootstrap');
  if (env.db.migrateOnStart && !env.db.synchronize) {
    await runMigrations(env.db, (message) => logger.log(message));
  }
  const app = await NestFactory.create(AppModule);
  configureApp(app, env);
  await app.listen(env.port, env.host);
  logger.log(`Smart Office Backend: http://${env.host}:${env.port}` + (env.swaggerEnabled ? `  (Swagger: /api)` : ''));
}
bootstrap().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
