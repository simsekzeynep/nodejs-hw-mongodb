import { Schema, model } from 'mongoose';

const sessionsSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true, ref: 'User' },
    accessToken: { type: String, required: true, unique: true },
    refreshToken: { type: String, required: true, unique: true },
    accessTokenValidUntil: { type: Date, required: true },
    refreshTokenValidUntil: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);

export const SessionsCollection = model('Session', sessionsSchema, 'sessions');
