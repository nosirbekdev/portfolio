import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service';
import { AdminBootstrapService } from './admin-bootstrap.service';

const PASSWORD = 'a-long-enough-password';

describe('AdminBootstrapService', () => {
  let prisma: { user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock } };

  const run = (env: Record<string, string | undefined>) => {
    const config = { get: (key: string) => env[key] } as unknown as ConfigService;
    return new AdminBootstrapService(
      prisma as unknown as PrismaService,
      config,
    ).onApplicationBootstrap();
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'u1' }),
        update: jest.fn(),
      },
    };
  });

  it('does nothing unless both variables are set', async () => {
    await run({ ADMIN_EMAIL: 'admin@example.com' });
    await run({ ADMIN_PASSWORD: PASSWORD });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('creates the admin with a cost-12 hash when the email is unknown', async () => {
    await run({ ADMIN_EMAIL: ' Admin@Example.com ', ADMIN_PASSWORD: PASSWORD });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@example.com' },
      select: { id: true },
    });
    const { data } = prisma.user.create.mock.calls[0][0];
    expect(data.email).toBe('admin@example.com');
    expect(bcrypt.getRounds(data.passwordHash)).toBe(12);
    expect(await bcrypt.compare(PASSWORD, data.passwordHash)).toBe(true);
  }, 20_000);

  it('never overwrites an existing user', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
    await run({ ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: PASSWORD });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('tolerates another instance creating it first', async () => {
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );
    await expect(
      run({ ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: PASSWORD }),
    ).resolves.toBeUndefined();
  }, 20_000);
});
