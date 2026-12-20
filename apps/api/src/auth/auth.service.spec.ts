import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService, hashToken, SupersededRefreshToken } from './auth.service';

const session = (over: Partial<{ revokedAt: Date | null; expiresAt: Date }> = {}) => ({
  id: 's1',
  userId: 'u1',
  tokenHash: hashToken('token'),
  revokedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  ...over,
});

describe('AuthService.refresh', () => {
  let prisma: {
    refreshSession: Record<'findUnique' | 'updateMany' | 'findMany' | 'deleteMany' | 'create', jest.Mock>;
  };
  let service: AuthService;

  beforeEach(() => {
    prisma = {
      refreshSession: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([{ id: 'old' }]),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const jwt = { signAsync: jest.fn().mockResolvedValue('access') } as unknown as JwtService;
    const config = {
      getOrThrow: (key: string) => (key === 'ACCESS_TOKEN_TTL_SECONDS' ? 900 : 30),
    } as unknown as ConfigService;
    service = new AuthService(prisma as unknown as PrismaService, jwt, config);
  });

  it('refuses a token rotated moments ago without revoking the other sessions', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue(
      session({ revokedAt: new Date(Date.now() - 5_000) }),
    );
    await expect(service.refresh('token')).rejects.toBeInstanceOf(SupersededRefreshToken);
    expect(prisma.refreshSession.updateMany).not.toHaveBeenCalled();
  });

  it('revokes every session of the user when a long-rotated token is replayed', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue(
      session({ revokedAt: new Date(Date.now() - 60_000) }),
    );
    const err = await service.refresh('token').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnauthorizedException);
    expect(err).not.toBeInstanceOf(SupersededRefreshToken);
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('prunes stale sessions on refresh, at most once per interval', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue(session());
    await service.refresh('token');
    await service.refresh('token');
    expect(prisma.refreshSession.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.refreshSession.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['old'] } },
    });
  });

  it('still refreshes when pruning fails', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue(session());
    prisma.refreshSession.findMany.mockRejectedValue(new Error('db down'));
    await expect(service.refresh('token')).resolves.toMatchObject({ accessToken: 'access' });
  });
});
