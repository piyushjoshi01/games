import type { Request, Response } from 'express';
import * as auth from '../services/auth.service';
import { analyze, publicRecord, userRecords } from '../services/results.service';

export const guest = async (req: Request, res: Response) => res.status(201).json(await auth.createGuest(req.body.displayName, req.body.avatar));
export const register = async (req: Request, res: Response) => res.status(201).json(await auth.register(req.body.email, req.body.password, req.body.displayName, req.body.avatar));
export const login = async (req: Request, res: Response) => res.json(await auth.login(req.body.email, req.body.password));
export const me = async (req: Request, res: Response) => res.json({ user: auth.toPublicUser(await auth.getUser(req.userId)) });
export const profile = async (req: Request, res: Response) => {
  const records = await userRecords(req.userId);
  const { totals, achievements } = analyze(records, req.userId);
  res.json({ totals, achievements, recent: records.slice(-8).reverse().map(publicRecord) });
};
