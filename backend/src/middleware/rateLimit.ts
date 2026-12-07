import rateLimit from 'express-rate-limit';

const base = { standardHeaders: 'draft-7' as const, legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, slow down.' } } };
export const apiLimiter = rateLimit({ ...base, windowMs: 60_000, limit: process.env.NODE_ENV === 'production' ? 240 : 5000 });
const prod = process.env.NODE_ENV === 'production';
export const authLimiter = rateLimit({ ...base, windowMs: 15 * 60_000, limit: prod ? 40 : 5000 });
export const joinLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 20 }); // makes room-code guessing impractical
