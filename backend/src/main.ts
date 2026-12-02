import './vercel-paths';
import * as fs from 'fs';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  if (fs.existsSync(path.resolve(process.cwd(), '.env'))) {
    try {
      await import('dotenv/config');
    } catch {
      // Ignore if dotenv is omitted from serverless bundle
    }
  }

  const logger = new Logger('Bootstrap');

  // Environment Validation
  const requiredEnv = ['DATABASE_URL', 'JWT_SECRET'];
  const missingEnv = requiredEnv.filter((env) => !process.env[env]);
  if (missingEnv.length > 0) {
    logger.error(
      `Missing required environment variables: ${missingEnv.join(', ')}`,
    );
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Strip /_/backend prefix when routed via Vercel Services rewrites
  app.use(
    (
      req: { url: string; originalUrl?: string },
      _res: unknown,
      next: () => void,
    ) => {
      if (req.url && req.url.startsWith('/_/backend')) {
        req.url = req.url.slice('/_/backend'.length) || '/';
      }
      next();
    },
  );

  // Error Handling
  app.useGlobalFilters(new AllExceptionsFilter());

  // Security Hardening
  app.use(helmet());
  app.enableCors({
    origin:
      process.env.CORS_ORIGIN?.split(',').map((origin) => origin.trim()) ||
      true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Graceful Shutdown
  app.enableShutdownHooks();

  const port = process.env.PORT || 3001;
  await app.listen(port);

  logger.log(`Application is running on: http://localhost:${port}`);
}
void bootstrap();
