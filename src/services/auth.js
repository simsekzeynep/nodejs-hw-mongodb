import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import createHttpError from 'http-errors';
import { isObjectIdOrHexString } from 'mongoose';
import { UsersCollection } from '../db/models/user.js';
import { SessionsCollection } from '../db/models/session.js';
import { FIFTEEN_MINUTES, THIRTY_DAYS } from '../constants/index.js';
import { sendEmail } from '../utils/sendMail.js';
import { renderResetEmail } from '../utils/renderResetEmail.js';
import {
  createResetToken,
  verifyResetToken,
  isCurrentPasswordVersion,
  invalidResetToken,
  buildResetLink,
} from '../utils/resetToken.js';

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

export const requestResetToken = async (email) => {
  const user = await UsersCollection.findOne({ email }).select('+password');
  if (!user) throw createHttpError(404, 'User not found!');

  const link = buildResetLink(createResetToken(user));

  try {
    await sendEmail({
      to: user.email,
      subject: 'Reset your password',
      html: await renderResetEmail({ name: user.name, link }),
      text: `Use this link within 5 minutes to reset your password: ${link}
If you did not request a reset, ignore this email.`,
    });
  } catch {
    throw createHttpError(
      500,
      'Failed to send the email, please try again later.',
      { expose: true },
    );
  }
};

export const resetPassword = async ({ token, password }) => {
  const payload = verifyResetToken(token);
  const user = await UsersCollection.findOne({
    _id: payload.sub,
    email: payload.email,
  }).select('+password');

  if (!user) throw createHttpError(404, 'User not found!');
  if (!isCurrentPasswordVersion(user, payload)) throw invalidResetToken();

  const passwordHash = await bcrypt.hash(password, 10);
  // The old hash in the filter prevents concurrent or repeated reset use.
  const result = await UsersCollection.updateOne(
    { _id: user._id, password: user.password },
    { $set: { password: passwordHash } },
  );
  if (!result.matchedCount) throw invalidResetToken();

  await SessionsCollection.deleteMany({ userId: String(user._id) });
};
