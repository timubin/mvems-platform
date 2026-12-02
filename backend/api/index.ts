import '../src/vercel-paths';
import * as fs from 'fs';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';

const server = express();
let bootstrapPromise: Promise<void> | null = null;

const createNestServer = async (expressInstance: Express) => {
  if (fs.existsSync(path.resolve(process.cwd(), '.env'))) {
    try {
      await import('dotenv/config');
    } catch {
      // Ignore if dotenv is omitted from serverless bundle
    }
  }

  const app = await NestFactory.create(
    AppModule,
    new ExpressAdapter(expressInstance),
    { rawBody: true },
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.use(helmet());
  app.enableCors({
    origin:
      process.env.CORS_ORIGIN?.split(',').map((origin) => origin.trim()) ||
      true,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();
};

bootstrapPromise = createNestServer(server);

export default async function handler(req: Request, res: Response) {
  if (req.url && req.url.startsWith('/_/backend')) {
    req.url = req.url.slice('/_/backend'.length) || '/';
  }
  await bootstrapPromise;
  return server(req, res);
}
