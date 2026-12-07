import type { Request, Response } from 'express';
import * as auth from '../services/auth.service';

export const guest = async (req: Request, res: Response) => res.status(201).json(await auth.createGuest(req.body.displayName, req.body.avatar));
export const register = async (req: Request, res: Response) => res.status(201).json(await auth.register(req.body.email, req.body.password, req.body.displayName, req.body.avatar));
export const login = async (req: Request, res: Response) => res.json(await auth.login(req.body.email, req.body.password));
export const me = async (req: Request, res: Response) => res.json({ user: auth.toPublicUser(await auth.getUser(req.userId)) });
