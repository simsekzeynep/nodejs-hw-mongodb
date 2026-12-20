import createHttpError from 'http-errors';

export const validateBody = (schema) => async (req, res, next) => {
  try {
    req.body = await schema.validateAsync(req.body, { abortEarly: false });
    next();
  } catch (err) {
    if (!err.isJoi) return next(err);

    const errors = err.details.map(({ message, path, type }) => ({
      message,
      path,
      type,
    }));

    next(createHttpError(400, 'Bad Request', { errors }));
  }
};
