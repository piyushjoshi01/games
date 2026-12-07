import { Schema, model, Types } from 'mongoose';

export interface ICustomChallenge {
  _id: Types.ObjectId;
  roomId: Types.ObjectId;
  createdBy: Types.ObjectId;
  startWord: string;
  targetWord: string;
  optimalMoves: number;
  theme: string;
  status: 'PENDING' | 'PLAYED';
  createdAt: Date;
}

const schema = new Schema<ICustomChallenge>({
  roomId: { type: Schema.Types.ObjectId, ref: 'GameRoom', required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  startWord: { type: String, required: true },
  targetWord: { type: String, required: true },
  optimalMoves: { type: Number, required: true },
  theme: { type: String, default: '', maxlength: 60 },
  status: { type: String, enum: ['PENDING', 'PLAYED'], default: 'PENDING' },
  createdAt: { type: Date, default: Date.now },
});
schema.index({ roomId: 1, createdAt: -1 });
schema.index({ roomId: 1, status: 1 });

export const CustomChallenge = model<ICustomChallenge>('CustomChallenge', schema);
