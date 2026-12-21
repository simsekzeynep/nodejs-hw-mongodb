import { createHmac, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import createHttpError from 'http-errors';
import { isObjectIdOrHexString } from 'mongoose';
import { RESET_TOKEN_TTL_SECONDS } from '../constants/index.js';
import { env } from './env.js';

const purpose = 'password-reset';

export const invalidResetToken = () =>
  createHttpError(401, 'Token is expired or invalid.');

// Bind a reset link to the current password without exposing its bcrypt hash.
const passwordVersion = (user) =>
  createHmac('sha256', env('JWT_SECRET'))
    .update(`password-reset:${user._id}:${user.password}`)
    .digest('hex');

export const createResetToken = (user) =>
  jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      purpose,
      passwordVersion: passwordVersion(user),
    },
    env('JWT_SECRET'),
    { algorithm: 'HS256', expiresIn: RESET_TOKEN_TTL_SECONDS },
  );

export const verifyResetToken = (token) => {
  const secret = env('JWT_SECRET');
  let payload;

  try {
    payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    throw invalidResetToken();
  }

  if (
    !payload ||
    payload.purpose !== purpose ||
    !isObjectIdOrHexString(payload.sub) ||
    typeof payload.email !== 'string' ||
    typeof payload.exp !== 'number' ||
    typeof payload.iat !== 'number' ||
    payload.exp - payload.iat !== RESET_TOKEN_TTL_SECONDS ||
    typeof payload.passwordVersion !== 'string' ||
    !/^[a-f0-9]{64}$/.test(payload.passwordVersion)
  ) {
    throw invalidResetToken();
  }

  return payload;
};

export const isCurrentPasswordVersion = (user, payload) =>
  timingSafeEqual(
    Buffer.from(payload.passwordVersion, 'hex'),
    Buffer.from(passwordVersion(user), 'hex'),
  );

export const buildResetLink = (token) => {
  const base = new URL(env('APP_DOMAIN'));
  if (
    !['http:', 'https:'].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  ) {
    throw new Error('Invalid APP_DOMAIN');
  }
  // Preserve an optional frontend base path, e.g. /auth in the course example.
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const link = new URL('reset-password', base);
  link.searchParams.set('token', token);
  return link.toString();
};
