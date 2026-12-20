import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import { LoggerModule } from 'nestjs-pino';
import { AuthModule } from './auth/auth.module';
import { ClientThrottlerGuard, loginIpThrottler } from './auth/client-throttler.guard';
import { CategoriesModule } from './categories/categories.module';
import { CommonModule } from './common/common.module';
import { ProblemFilter } from './common/problem.filter';
import { Env, validateEnv } from './config/env.validation';
import { ContactModule } from './contact/contact.module';
import { ExperiencesModule } from './experiences/experiences.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { ProfileModule } from './profile/profile.module';
import { ProjectsModule } from './projects/projects.module';
import { UploadsModule } from './uploads/uploads.module';

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const nodeEnv = config.get('NODE_ENV', { infer: true });
        return {
          pinoHttp: {
            level: nodeEnv === 'test' ? 'silent' : 'info',
            // A client-supplied id is kept only when it looks like one; it ends up in logs.
            genReqId: (req) => {
              const given = req.headers['x-request-id'];
              return typeof given === 'string' && REQUEST_ID.test(given) ? given : randomUUID();
            },
            // Request bodies are never logged; these cover what pino-http logs by default.
            redact: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.headers["x-proxy-secret"]',
              'res.headers["set-cookie"]',
            ],
            autoLogging: { ignore: (req) => req.url?.startsWith('/api/v1/health') ?? false },
            // pino-pretty is a devDependency, so it is only loaded in development.
            transport:
              nodeEnv === 'development'
                ? { target: 'pino-pretty', options: { singleLine: true } }
                : undefined,
          },
        };
      },
    }),
    // loginIpThrottler only applies to login; the guard skips it on every other route.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }, loginIpThrottler]),
    PrismaModule,
    CommonModule,
    AuthModule,
    ProfileModule,
    CategoriesModule,
    ProjectsModule,
    ExperiencesModule,
    ContactModule,
    UploadsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}
