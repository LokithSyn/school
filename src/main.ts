import 'reflect-metadata';
import { existsSync } from 'fs';
import { join } from 'path';
if (existsSync('.env')) process.loadEnvFile('.env');

import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as ejs from 'ejs';

async function bootstrap() {
  // Imported after .env is loaded so module-level settings see it.
  const { AppModule } = await import('./app.module');
  const { PageErrorFilter } = await import('./errors');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.engine('ejs', (ejs as any).__express ?? (ejs as any).default.__express);
  app.setViewEngine('ejs');
  app.setBaseViewsDir(join(process.cwd(), 'views'));
  app.useStaticAssets(join(process.cwd(), 'public'));
  app.useGlobalFilters(new PageErrorFilter());
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
