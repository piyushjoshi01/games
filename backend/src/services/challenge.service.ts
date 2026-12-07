import { Types } from 'mongoose';
import { CustomChallenge } from '../models';
import { cleanText } from '../utils/sanitize';
import { AppError } from '../utils/errors';
import { verifyCustomChallenge } from './puzzle.service';

export async function createChallenge(roomId: Types.ObjectId, userId: string, input: { startWord: string; targetWord: string; theme?: string }) {
  const count = await CustomChallenge.countDocuments({ roomId, status: 'PENDING' });
  if (count >= 20) throw new AppError(429, 'TOO_MANY_CHALLENGES', 'Play some of your pending challenges first!');
  const p = verifyCustomChallenge(input.startWord, input.targetWord);
  const c = await CustomChallenge.create({
    roomId, createdBy: userId, startWord: p.startWord, targetWord: p.targetWord, optimalMoves: p.optimalMoves, theme: cleanText(input.theme ?? '', 60),
  });
  return toDto(c);
}

export async function listChallenges(roomId: Types.ObjectId, limit = 20) {
  const items = await CustomChallenge.find({ roomId, status: 'PENDING' }).sort({ createdAt: -1 }).limit(limit).lean();
  return items.map(toDto);
}

export const toDto = (c: { _id: Types.ObjectId; createdBy: Types.ObjectId; startWord: string; targetWord: string; optimalMoves: number; theme: string; status: string }) => ({
  id: String(c._id), createdBy: String(c.createdBy), startWord: c.startWord, targetWord: c.targetWord, optimalMoves: c.optimalMoves, theme: c.theme, status: c.status,
});
