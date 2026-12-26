import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, NestMiddleware,
  UnauthorizedException, mixin,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { Model, isValidObjectId } from 'mongoose';
import { Role, User, UserDoc } from './schemas';

export type AppRequest = Request & { user?: UserDoc };

const COOKIE = 'sc_session';
const MAX_AGE = 8 * 60 * 60 * 1000;
const production = process.env.NODE_ENV === 'production';

if (production && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET must be set in production');
const secret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
const sign = (value: string) => createHmac('sha256', secret).update(value).digest('base64url');

export function startSession(res: Response, userId: string) {
  const value = `${userId}.${Date.now() + MAX_AGE}`;
  res.cookie(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true, sameSite: 'lax', secure: production, maxAge: MAX_AGE,
  });
}

export function endSession(res: Response) {
  res.clearCookie(COOKIE);
}

function readSession(req: Request): string | null {
  const token = req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];
  if (!token) return null;
  const [id, expires, mac] = decodeURIComponent(token).split('.');
  const expected = Buffer.from(sign(`${id}.${expires}`));
  const given = Buffer.from(mac ?? '');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return Number(expires) > Date.now() && isValidObjectId(id) ? id : null;
}

/** Loads the signed-in user (if any) and rejects cross-site form posts. */
@Injectable()
export class SessionMiddleware implements NestMiddleware {
  constructor(@InjectModel(User.name) private users: Model<User>) {}

  async use(req: AppRequest, res: Response, next: NextFunction) {
    const origin = req.headers.origin;
    if (req.method !== 'GET' && req.method !== 'HEAD' && origin) {
      let host = '';
      try { host = new URL(origin).host; } catch { /* opaque origin */ }
      if (host !== req.headers.host) return res.status(403).send('Cross-site request blocked');
    }
    const id = readSession(req);
    if (id) req.user = (await this.users.findById(id)) ?? undefined;
    res.locals.user = req.user ?? null;
    next();
  }
}

export function Roles(...roles: Role[]) {
  class RoleGuard implements CanActivate {
    canActivate(context: ExecutionContext) {
      const { user } = context.switchToHttp().getRequest<AppRequest>();
      if (!user) throw new UnauthorizedException();
      if (!roles.includes(user.role)) throw new ForbiddenException('You do not have access to this page.');
      return true;
    }
  }
  return mixin(RoleGuard);
}
