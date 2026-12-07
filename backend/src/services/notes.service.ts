import { Types } from 'mongoose';
import { LoveNote } from '../models';
import { badRequest } from '../utils/errors';
import { cleanText } from '../utils/sanitize';

export async function addNote(roomId: Types.ObjectId, senderId: string, raw: string) {
  const message = cleanText(raw, 280);
  if (!message) throw badRequest('EMPTY_NOTE', 'Write something sweet first.');
  const note = await LoveNote.create({ roomId, senderId, message });
  return { id: String(note._id), senderId, message, createdAt: note.createdAt.toISOString() };
}

export async function listNotes(roomId: Types.ObjectId, limit = 30) {
  const notes = await LoveNote.find({ roomId }).sort({ createdAt: -1 }).limit(limit).lean();
  return notes.reverse().map((n) => ({ id: String(n._id), senderId: String(n.senderId), message: n.message, createdAt: n.createdAt.toISOString() }));
}
