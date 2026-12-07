import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../utils/errors';

export const validateBody = (schema: ZodType) => (req: Request, _res: Response, next: NextFunction) => {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) return next(new AppError(400, 'VALIDATION_ERROR', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ')));
  req.body = r.data;
  next();
};
export const validateParams = (schema: ZodType) => (req: Request, _res: Response, next: NextFunction) => {
  const r = schema.safeParse(req.params);
  if (!r.success) return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid parameters'));
  Object.assign(req.params, r.data as object);
  next();
};
