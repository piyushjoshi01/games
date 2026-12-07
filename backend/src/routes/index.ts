import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import * as authC from '../controllers/auth.controller';
import * as roomC from '../controllers/room.controller';
import { requireAuth } from '../middleware/auth';
import { validateBody, validateParams } from '../middleware/validate';
import { authLimiter, joinLimiter } from '../middleware/rateLimit';
import { guestSchema, registerSchema, loginSchema, createRoomSchema, joinRoomSchema, codeParams, challengeSchema, checkRoomSchema } from '../validators/schemas';

// Express 5 forwards rejected promises to the error handler, so handlers can be plain async functions.
export const router = Router();

router.get('/health', (_req: Request, res: Response) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));

router.post('/auth/guest', authLimiter, validateBody(guestSchema), authC.guest);
router.post('/auth/register', authLimiter, validateBody(registerSchema), authC.register);
router.post('/auth/login', authLimiter, validateBody(loginSchema), authC.login);
router.get('/auth/me', requireAuth, authC.me);
router.get('/profile', requireAuth, authC.profile);

router.post('/rooms', requireAuth, validateBody(createRoomSchema), roomC.create);
router.post('/rooms/join', requireAuth, joinLimiter, validateBody(joinRoomSchema), roomC.join);
router.post('/rooms/check', requireAuth, joinLimiter, validateBody(checkRoomSchema), roomC.check);
router.get('/rooms/mine', requireAuth, roomC.mine);
router.get('/rooms/:code', requireAuth, validateParams(codeParams), roomC.get);
router.get('/rooms/:code/history', requireAuth, validateParams(codeParams), roomC.history);
router.get('/rooms/:code/notes', requireAuth, validateParams(codeParams), roomC.listNotes);
router.get('/rooms/:code/challenges', requireAuth, validateParams(codeParams), roomC.listChallenges);
router.post('/rooms/:code/challenges', requireAuth, validateParams(codeParams), validateBody(challengeSchema), roomC.createChallenge);
