import type { NextFunction, Request, Response } from 'express';
import { getUser, verifyToken } from '../services/auth.service';
import { unauthorized } from '../utils/errors';

declare module 'express-serve-static-core' {
  interface Request { userId: string }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) throw unauthorized();
    const id = verifyToken(h.slice(7));
    await getUser(id);
    req.userId = id;
    next();
  } catch (e) { next(e); }
}
