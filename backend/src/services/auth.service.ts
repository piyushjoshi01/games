import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, IUser } from '../models';
import { AppError, conflict, unauthorized } from '../utils/errors';
import { cleanText } from '../utils/sanitize';

export interface PublicUser { id: string; displayName: string; avatar: string }
export const toPublicUser = (u: Pick<IUser, '_id' | 'displayName' | 'avatar'>): PublicUser => ({ id: String(u._id), displayName: u.displayName, avatar: u.avatar });

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'], algorithm: 'HS256' });
}

export function verifyToken(token: string): string {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub) throw new Error('bad payload');
    return String(payload.sub);
  } catch {
    throw unauthorized('Invalid or expired session');
  }
}

export async function createGuest(displayName: string, avatar: string) {
  const user = await User.create({ displayName: cleanText(displayName, 24) || 'Guest', avatar });
  return { user: toPublicUser(user), token: signToken(String(user._id)) };
}

export async function register(email: string, password: string, displayName: string, avatar: string) {
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const user = await User.create({ email, passwordHash, displayName: cleanText(displayName, 24) || 'Player', avatar });
    return { user: toPublicUser(user), token: signToken(String(user._id)) };
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw conflict('EMAIL_TAKEN', 'An account with that email already exists.');
    throw e;
  }
}

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
export async function login(email: string, password: string) {
  const user = await User.findOne({ email }).select('+passwordHash');
  // always run bcrypt to avoid leaking which emails exist through timing
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'BAD_CREDENTIALS', 'Incorrect email or password.');
  user.lastSeenAt = new Date();
  await user.save();
  return { user: toPublicUser(user), token: signToken(String(user._id)) };
}

export async function getUser(id: string) {
  const user = await User.findByIdAndUpdate(id, { lastSeenAt: new Date() }, { returnDocument: 'after' }).lean();
  if (!user) throw unauthorized('Account no longer exists');
  return user;
}
