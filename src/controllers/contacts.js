import createHttpError from 'http-errors';
import {
  saveFileToCloudinary,
  discardCloudinaryUpload,
} from '../utils/saveFileToCloudinary.js';
import { cleanupUpload } from '../utils/uploadFiles.js';
import { parsePaginationParams } from '../utils/parsePaginationParams.js';
import { parseSortParams } from '../utils/parseSortParams.js';
import { parseFilterParams } from '../utils/parseFilterParams.js';
import {
  getAllContacts,
  getContactById,
  createContact,
  updateContact,
  deleteContact,
} from '../services/contacts.js';

const contactFields = [
  'name',
  'phoneNumber',
  'email',
  'isFavourite',
  'contactType',
];

const getContactPayload = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createHttpError(400, 'A JSON object is required');
  }

  return Object.fromEntries(
    contactFields
      .filter((field) => Object.hasOwn(body, field))
      .map((field) => [field, body[field]]),
  );
};

export const getContactsController = async (req, res) => {
  const { page, perPage } = parsePaginationParams(req.query);
  const { sortBy, sortOrder } = parseSortParams(req.query);
  const filter = parseFilterParams(req.query);

  const contacts = await getAllContacts({
    userId: req.user._id,
    page,
    perPage,
    sortBy,
    sortOrder,
    filter,
  });

  res.status(200).json({
    status: 200,
    message: 'Successfully found contacts!',
    data: contacts,
  });
};

export const getContactByIdController = async (req, res) => {
  const { contactId } = req.params;
  const contact = await getContactById(contactId, req.user._id);

  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  res.status(200).json({
    status: 200,
    message: `Successfully found contact with id ${contactId}!`,
    data: contact,
  });
};

// The photo URL is added by the server, never accepted from req.body.
const saveWithPhoto = async (req, save) => {
  const payload = getContactPayload(req.body);
  let asset;
  try {
    if (req.file) {
      asset = await saveFileToCloudinary(req.file);
      payload.photo = asset.url;
    }
    const contact = await save(payload);
    if (!contact) throw createHttpError(404, 'Contact not found');
    return contact;
  } catch (error) {
    await discardCloudinaryUpload(asset, req.log);
    throw error;
  } finally {
    await cleanupUpload(req.file, req.log);
    req.file = undefined;
  }
};

export const createContactController = async (req, res) => {
  const contact = await saveWithPhoto(req, (payload) =>
    createContact({ ...payload, userId: req.user._id }),
  );

  res.status(201).json({
    status: 201,
    message: 'Successfully created a contact!',
    data: contact,
  });
};

export const patchContactController = async (req, res) => {
  const { contactId } = req.params;

  // Do not upload to Cloudinary for a record the caller does not own.
  // The actual update still carries the same owner filter.
  if (req.file && !(await getContactById(contactId, req.user._id))) {
    throw createHttpError(404, 'Contact not found');
  }

  const contact = await saveWithPhoto(req, (payload) =>
    updateContact(contactId, payload, req.user._id),
  );

  res.status(200).json({
    status: 200,
    message: 'Successfully patched a contact!',
    data: contact,
  });
};

export const deleteContactController = async (req, res) => {
  const { contactId } = req.params;
  const contact = await deleteContact(contactId, req.user._id);

  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  res.status(204).send();
};
