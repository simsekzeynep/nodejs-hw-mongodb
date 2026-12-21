import multer from 'multer';
import createHttpError from 'http-errors';
import { cleanupUpload } from '../utils/uploadFiles.js';

export const errorHandler = async (err, req, res, next) => {
  await cleanupUpload(req.file, req.log);
  if (err instanceof multer.MulterError) {
    err = createHttpError(
      err.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Photo is too large'
        : 'Invalid multipart upload',
    );
  }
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
      process.env.NODE_ENV === 'production' && err.expose !== true
        ? 'Internal server error'
        : err.message,
  });
};
