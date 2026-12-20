import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  async onModuleInit() {
    await this.$connect();
  }

  /**
   * Runs after the HTTP server has closed, so requests still in flight during shutdown
   * finish with a working connection instead of failing on a closed one.
   */
  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
