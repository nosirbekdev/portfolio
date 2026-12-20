import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { ADMIN_PASSWORD_HASH_COST } from './admin-password';

/**
 * Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD when the API starts, so a host
 * without a shell (and an image without ts-node for the seed) still gets one. Only ever
 * creates: an existing user's password is never touched, so leaving the variables set, or
 * changing ADMIN_PASSWORD later, cannot reset it. The password rules are checked by
 * env validation before this runs.
 */
@Injectable()
export class AdminBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const email = this.config.get<string>('ADMIN_EMAIL')?.trim().toLowerCase();
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!email || !password) return;

    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) return;

    const passwordHash = await bcrypt.hash(password, ADMIN_PASSWORD_HASH_COST);
    try {
      const user = await this.prisma.user.create({ data: { email, passwordHash } });
      this.logger.log({ userId: user.id }, 'Admin user created from ADMIN_EMAIL');
    } catch (err) {
      // Another instance starting at the same time created it first.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return;
      throw err;
    }
  }
}
