import { Schema, model, Types } from 'mongoose';

export interface IUser {
  _id: Types.ObjectId;
  displayName: string;
  avatar: string;
  email?: string;
  passwordHash?: string;
  createdAt: Date;
  lastSeenAt: Date;
}

const userSchema = new Schema<IUser>({
  displayName: { type: String, required: true, trim: true, minlength: 1, maxlength: 24 },
  avatar: { type: String, required: true, default: 'heart', maxlength: 32 },
  email: { type: String, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, select: false },
  createdAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
});
// unique only for docs that actually have an email (guests have none)
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
userSchema.index({ lastSeenAt: 1 });

export const User = model<IUser>('User', userSchema);
