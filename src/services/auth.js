import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import createHttpError from 'http-errors';
import { isObjectIdOrHexString } from 'mongoose';
import { UsersCollection } from '../db/models/user.js';
import { SessionsCollection } from '../db/models/session.js';
import { FIFTEEN_MINUTES, THIRTY_DAYS } from '../constants/index.js';

const createSession = () => {
  const now = Date.now();

  return {
    accessToken: randomBytes(30).toString('base64'),
    refreshToken: randomBytes(30).toString('base64'),
    accessTokenValidUntil: new Date(now + FIFTEEN_MINUTES),
    refreshTokenValidUntil: new Date(now + THIRTY_DAYS),
  };
};

const saveSession = async (userId) => {
  try {
    return await SessionsCollection.create({
      userId: String(userId),
      ...createSession(),
    });
  } catch (err) {
    if (err.code === 11000) {
      throw createHttpError(409, 'Session changed, please retry');
    }
    throw err;
  }
};

export const registerUser = async ({ name, email, password }) => {
  const existingUser = await UsersCollection.findOne({ email });
  if (existingUser) throw createHttpError(409, 'Email in use');

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    return await UsersCollection.create({
      name,
      email,
      password: passwordHash,
    });
  } catch (err) {
    if (err.code === 11000) throw createHttpError(409, 'Email in use');
    throw err;
  }
};

export const loginUser = async ({ email, password }) => {
  const user = await UsersCollection.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw createHttpError(401, 'Invalid email or password');
  }

  await SessionsCollection.deleteMany({ userId: String(user._id) });
  return saveSession(user._id);
};

const hasSessionCredentials = ({ sessionId, refreshToken }) =>
  isObjectIdOrHexString(sessionId) &&
  typeof refreshToken === 'string' &&
  refreshToken.length > 0;

export const refreshUsersSession = async ({ sessionId, refreshToken }) => {
  if (!hasSessionCredentials({ sessionId, refreshToken })) {
    throw createHttpError(401, 'Session not found');
  }

  const session = await SessionsCollection.findOne({
    _id: sessionId,
    refreshToken,
  });

  if (!session) throw createHttpError(401, 'Session not found');
  if (Date.now() >= session.refreshTokenValidUntil.getTime()) {
    throw createHttpError(401, 'Session token expired');
  }

  // Consume an old refresh token only once, including concurrent requests.
  const consumed = await SessionsCollection.findOneAndDelete({
    _id: sessionId,
    refreshToken,
    refreshTokenValidUntil: { $gt: new Date() },
  });
  if (!consumed) throw createHttpError(401, 'Session not found');

  return saveSession(consumed.userId);
};

export const logoutUser = async ({ sessionId, refreshToken }) => {
  if (!hasSessionCredentials({ sessionId, refreshToken })) return;

  await SessionsCollection.deleteOne({ _id: sessionId, refreshToken });
};
