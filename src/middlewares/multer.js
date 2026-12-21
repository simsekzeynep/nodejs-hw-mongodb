import multer from 'multer';
import { randomUUID } from 'node:crypto';
import createHttpError from 'http-errors';
import { fileTypeFromFile } from 'file-type';
import { MAX_PHOTO_SIZE } from '../constants/index.js';
import { TEMP_UPLOAD_DIR, createDirIfNotExists } from '../utils/uploadFiles.js';

const imageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    createDirIfNotExists(TEMP_UPLOAD_DIR).then(
      () => cb(null, TEMP_UPLOAD_DIR),
      (error) => cb(error),
    );
  },
  filename(_req, _file, cb) {
    cb(null, randomUUID());
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_PHOTO_SIZE,
    files: 1,
    fields: 10,
    fieldSize: 16 * 1024,
    parts: 12,
  },
  fileFilter(_req, file, cb) {
    if (!imageTypes.has(file.mimetype)) {
      return cb(createHttpError(400, 'Unsupported image type'));
    }
    cb(null, true);
  },
});

export const validateUploadedPhoto = async (req, res, next) => {
  if (!req.file) return next();

  // The client-supplied MIME type is not enough: inspect file signatures.
  let detected;
  try {
    detected = await fileTypeFromFile(req.file.path);
  } catch (error) {
    if (error.code) throw error;
    throw createHttpError(400, 'Invalid image file');
  }
  if (
    !detected ||
    detected.mime !== req.file.mimetype ||
    !imageTypes.has(detected.mime)
  ) {
    throw createHttpError(400, 'Invalid image file');
  }
  next();
};

export const normalizeMultipartBody = (req, res, next) => {
  if (req.is('multipart/form-data') && req.body) {
    if (req.body.isFavourite === 'true') req.body.isFavourite = true;
    if (req.body.isFavourite === 'false') req.body.isFavourite = false;
  }
  next();
};
