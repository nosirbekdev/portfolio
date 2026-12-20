import {
  ArgumentMetadata,
  HttpStatus,
  INestApplication,
  PipeTransform,
  ValidationPipe,
  ValidationPipeOptions,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

const validation: ValidationPipeOptions = {
  whitelist: true,
  transform: true,
  errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
};

/**
 * Bodies are strict: an unknown field is a client bug and answered 422. Query strings are
 * lenient: links carry tracking parameters (utm_source, fbclid, ...), so unknown ones are
 * dropped rather than turning a shared link into an error page.
 */
class RequestValidationPipe implements PipeTransform {
  private readonly strict = new ValidationPipe({ ...validation, forbidNonWhitelisted: true });
  private readonly lenient = new ValidationPipe({ ...validation, forbidNonWhitelisted: false });

  transform(value: unknown, metadata: ArgumentMetadata) {
    return (metadata.type === 'query' ? this.lenient : this.strict).transform(value, metadata);
  }
}

/** Everything that shapes HTTP behaviour, shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const express = app as NestExpressApplication;

  if (config.get<boolean>('TRUST_PROXY')) {
    express.set('trust proxy', 1);
  }

  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config
      .getOrThrow<string>('CORS_ORIGIN')
      .split(',')
      .map((origin) => origin.trim()),
    credentials: true,
  });
  // Explicit limits; an oversized body is answered 413 by ProblemFilter. Uploads use multipart.
  // Registered after helmet and CORS so error answers still carry their headers.
  express.useBodyParser('json', { limit: '1mb' });
  express.useBodyParser('urlencoded', { limit: '100kb', extended: false });
  app.useGlobalPipes(new RequestValidationPipe());
  app.enableShutdownHooks();
}
