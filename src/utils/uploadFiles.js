import path from 'node:path';
import fs from 'node:fs/promises';

export const TEMP_UPLOAD_DIR = path.join(process.cwd(), 'temp');

export const createDirIfNotExists = (directory) =>
  fs.mkdir(directory, { recursive: true });

export const cleanupUpload = async (file, log) => {
  if (!file?.path) return;
  try {
    await fs.rm(file.path, { force: true });
  } catch (error) {
    log?.warn({ code: error.code }, 'Temporary upload cleanup failed');
  }
};
