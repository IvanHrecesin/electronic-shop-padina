import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { PermissionCode } from '../auth/permissions';

export interface AuthUser {
  id: string;
  companyId: string;
  sessionId: string;
  email: string;
  permissions: Set<string>;
  /** Empty = unrestricted access to all business locations. */
  locationIds: string[];
}

export interface RequestContext {
  user: AuthUser;
  ip?: string;
  userAgent?: string;
}

export type AuthedRequest = Request & { user?: AuthUser };

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSIONS_KEY = 'permissions';
/** Requires ALL listed permissions. */
export const RequirePermissions = (...permissions: PermissionCode[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  return req.user!;
});

/** Authenticated user plus request metadata - used for audit logging. */
export const Ctx = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestContext => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  return {
    user: req.user!,
    ip: req.ip,
    userAgent: req.headers['user-agent']?.slice(0, 255),
  };
});
