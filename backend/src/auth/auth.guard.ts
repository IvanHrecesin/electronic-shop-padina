import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthedRequest, IS_PUBLIC, PERMISSIONS_KEY } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';

export interface AccessTokenPayload {
  sub: string;
  cid: string;
  sid: string;
}

/** Global guard: authenticates the bearer token and enforces @RequirePermissions. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('auth.missingToken');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(header.slice(7));
    } catch {
      throw new UnauthorizedException('auth.invalidToken');
    }

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, companyId: payload.cid, isActive: true, deletedAt: null },
      select: {
        id: true,
        email: true,
        companyId: true,
        roles: { select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } } },
        locations: { select: { locationId: true } },
        sessions: { where: { id: payload.sid, revokedAt: null }, select: { id: true } },
      },
    });
    if (!user || user.sessions.length === 0) throw new UnauthorizedException('auth.sessionExpired');

    const permissions = new Set(
      user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code)),
    );
    req.user = {
      id: user.id,
      email: user.email,
      companyId: user.companyId,
      sessionId: payload.sid,
      permissions,
      locationIds: user.locations.map((l) => l.locationId),
    };

    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets) ?? [];
    const missing = required.filter((p) => !permissions.has(p));
    if (missing.length) throw new ForbiddenException(`auth.forbidden:${missing.join(',')}`);
    return true;
  }
}
