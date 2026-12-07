import { Schema, model, Types } from 'mongoose';

export interface ILoveNote {
  _id: Types.ObjectId;
  roomId: Types.ObjectId;
  senderId: Types.ObjectId;
  message: string;
  createdAt: Date;
}

const schema = new Schema<ILoveNote>({
  roomId: { type: Schema.Types.ObjectId, ref: 'GameRoom', required: true },
  senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  message: { type: String, required: true, minlength: 1, maxlength: 500 },
  createdAt: { type: Date, default: Date.now },
});
schema.index({ roomId: 1, createdAt: -1 });

export const LoveNote = model<ILoveNote>('LoveNote', schema);
