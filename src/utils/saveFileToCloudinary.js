import { v2 as cloudinary } from 'cloudinary';
import { CLOUDINARY } from '../constants/index.js';
import { env } from './env.js';

const configureCloudinary = () => {
  cloudinary.config({
    secure: true,
    cloud_name: env(CLOUDINARY.CLOUD_NAME),
    api_key: env(CLOUDINARY.API_KEY),
    api_secret: env(CLOUDINARY.API_SECRET),
  });
};

export const saveFileToCloudinary = async (file) => {
  configureCloudinary();
  const result = await cloudinary.uploader.upload(file.path, {
    resource_type: 'image',
    folder: 'contacts',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
    timeout: 20000,
  });

  const asset = { url: result.secure_url, publicId: result.public_id };
  if (
    typeof asset.url !== 'string' ||
    !asset.url.startsWith('https://') ||
    typeof asset.publicId !== 'string' ||
    !asset.publicId
  ) {
    await discardCloudinaryUpload(asset);
    throw new Error('Invalid Cloudinary upload response');
  }
  return asset;
};

export const discardCloudinaryUpload = async (asset, log) => {
  if (!asset?.publicId) return;
  try {
    await cloudinary.uploader.destroy(asset.publicId, {
      resource_type: 'image',
      invalidate: true,
    });
  } catch {
    log?.warn('Unable to remove unassociated photo');
  }
};
