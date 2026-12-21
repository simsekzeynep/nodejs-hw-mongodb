export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({
      status: err.status,
      message: err.name,
      data: {
        message:
          err.type === 'entity.parse.failed'
            ? 'Invalid JSON body'
            : err.message,
        ...(Array.isArray(err.errors) && { errors: err.errors }),
      },
    });
  }

  req.log?.error(
    { errorName: err.name, errorCode: err.code },
    'Request failed',
  );

  res.status(500).json({
    status: 500,
    message: 'Something went wrong',
    data:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message,
  });
};
