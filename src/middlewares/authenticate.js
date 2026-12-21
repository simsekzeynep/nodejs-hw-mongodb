import createHttpError from 'http-errors';
import { isObjectIdOrHexString } from 'mongoose';
import { SessionsCollection } from '../db/models/session.js';
import { UsersCollection } from '../db/models/user.js';

export const authenticate = async (req, res, next) => {
  try {
    const header = req.get('Authorization');
    if (!header) {
      return next(createHttpError(401, 'Please provide Authorization header'));
    }

    const [scheme, token, ...extra] = header.trim().split(/\s+/);
    if (scheme.toLowerCase() !== 'bearer' || !token || extra.length) {
      return next(createHttpError(401, 'Auth header should be of type Bearer'));
    }

    const session = await SessionsCollection.findOne({ accessToken: token });
    if (!session) return next(createHttpError(401, 'Session not found'));
    if (Date.now() >= session.accessTokenValidUntil.getTime()) {
      return next(createHttpError(401, 'Access token expired'));
    }
    if (!isObjectIdOrHexString(session.userId)) {
      return next(createHttpError(401, 'User not found'));
    }

    const user = await UsersCollection.findById(session.userId);
    if (!user) return next(createHttpError(401, 'User not found'));

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};
