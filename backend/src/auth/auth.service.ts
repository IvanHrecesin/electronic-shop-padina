import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenPayload } from './auth.guard';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
export const BCRYPT_ROUNDS = 12;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  // Used to keep timing similar when the e-mail does not exist.
  private readonly dummyHash = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_ROUNDS);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string, client: ClientInfo) {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase().trim(), deletedAt: null },
    });

    if (!user) {
      await bcrypt.compare(password, this.dummyHash);
      throw new UnauthorizedException('auth.invalidCredentials');
    }
    if (!user.isActive) throw new UnauthorizedException('auth.accountDisabled');
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('auth.accountLocked');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      const failed = user.failedLoginCount + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: failed >= MAX_FAILED_LOGINS ? 0 : failed,
          lockedUntil: failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
      await this.prisma.auditLog.create({
        data: { companyId: user.companyId, userId: user.id, action: 'auth.login_failed', entityType: 'User', entityId: user.id, ipAddress: client.ip, userAgent: client.userAgent },
      });
      throw new UnauthorizedException('auth.invalidCredentials');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    await this.prisma.auditLog.create({
      data: { companyId: user.companyId, userId: user.id, action: 'auth.login', entityType: 'User', entityId: user.id, ipAddress: client.ip, userAgent: client.userAgent },
    });
    return this.createSession(user.id, user.companyId, client);
  }

  /** Refresh-token rotation: the presented token is revoked and a new pair issued. */
  async refresh(rawToken: string | undefined, client: ClientInfo) {
    const parsed = this.parseRefreshToken(rawToken);
    if (!parsed) throw new UnauthorizedException('auth.sessionExpired');

    const session = await this.prisma.session.findUnique({
      where: { id: parsed.sessionId },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('auth.sessionExpired');
    }
    const a = Buffer.from(sha256(parsed.secret));
    const b = Buffer.from(session.refreshTokenHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      // Possible token reuse - revoke every session of this user.
      await this.prisma.session.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('auth.sessionExpired');
    }
    if (!session.user.isActive || session.user.deletedAt) throw new UnauthorizedException('auth.accountDisabled');

    await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    return this.createSession(session.userId, session.user.companyId, client);
  }

  async logout(rawToken: string | undefined) {
    const parsed = this.parseRefreshToken(rawToken);
    if (!parsed) return;
    await this.prisma.session.updateMany({
      where: { id: parsed.sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeSession(sessionId: string) {
    await this.prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async profile(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        language: true,
        lastLoginAt: true,
        company: { select: { id: true, name: true, logoUrl: true } },
        roles: {
          select: {
            role: {
              select: { code: true, name: true, permissions: { select: { permission: { select: { code: true } } } } },
            },
          },
        },
        locations: { select: { location: { select: { id: true, name: true, code: true } } } },
      },
    });
    const { roles, locations, ...rest } = user;
    return {
      ...rest,
      roles: roles.map((r) => ({ code: r.role.code, name: r.role.name })),
      permissions: [...new Set(roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code)))].sort(),
      locations: locations.map((l) => l.location),
    };
  }

  async setLanguage(userId: string, language: 'sr' | 'en') {
    await this.prisma.user.update({ where: { id: userId }, data: { language } });
    return { language };
  }

  async changePassword(userId: string, sessionId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await bcrypt.compare(current, user.passwordHash))) {
      throw new BadRequestException('auth.wrongCurrentPassword');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await bcrypt.hash(next, BCRYPT_ROUNDS), passwordChangedAt: new Date() },
      }),
      // Sign out every other device.
      this.prisma.session.updateMany({
        where: { userId, revokedAt: null, NOT: { id: sessionId } },
        data: { revokedAt: new Date() },
      }),
      this.prisma.auditLog.create({
        data: { companyId: user.companyId, userId, action: 'auth.password_changed', entityType: 'User', entityId: userId },
      }),
    ]);
  }

  private async createSession(userId: string, companyId: string, client: ClientInfo) {
    const secret = randomBytes(48).toString('base64url');
    const ttlDays = env().REFRESH_TOKEN_TTL_DAYS;
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash: sha256(secret),
        userAgent: client.userAgent?.slice(0, 255),
        ipAddress: client.ip,
        expiresAt: new Date(Date.now() + ttlDays * 86_400_000),
      },
    });
    const payload: AccessTokenPayload = { sub: userId, cid: companyId, sid: session.id };
    const accessToken = await this.jwt.signAsync(payload);
    return {
      accessToken,
      refreshToken: `${session.id}.${secret}`,
      refreshExpiresAt: session.expiresAt,
      user: await this.profile(userId),
    };
  }

  private parseRefreshToken(raw: string | undefined) {
    if (!raw) return null;
    const idx = raw.indexOf('.');
    if (idx <= 0) return null;
    const sessionId = raw.slice(0, idx);
    const secret = raw.slice(idx + 1);
    if (!/^[0-9a-f-]{36}$/i.test(sessionId) || secret.length < 32) return null;
    return { sessionId, secret };
  }
}
