import { isObjectIdOrHexString } from 'mongoose';
import createHttpError from 'http-errors';

export const isValidId = (req, res, next) => {
  const { contactId } = req.params;

  if (!isObjectIdOrHexString(contactId)) {
    return next(createHttpError(404, 'Not found'));
  }

  next();
};
