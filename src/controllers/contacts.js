import createHttpError from 'http-errors';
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
  const contacts = await getAllContacts();

  res.status(200).json({
    status: 200,
    message: 'Successfully found contacts!',
    data: contacts,
  });
};

export const getContactByIdController = async (req, res) => {
  const { contactId } = req.params;
  const contact = await getContactById(contactId);

  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  res.status(200).json({
    status: 200,
    message: `Successfully found contact with id ${contactId}!`,
    data: contact,
  });
};

export const createContactController = async (req, res) => {
  const payload = getContactPayload(req.body);
  const requiredFields = ['name', 'phoneNumber', 'contactType'];

  for (const field of requiredFields) {
    if (typeof payload[field] !== 'string' || !payload[field].trim()) {
      throw createHttpError(400, `${field} is required`);
    }
  }

  const contact = await createContact(payload);

  res.status(201).json({
    status: 201,
    message: 'Successfully created a contact!',
    data: contact,
  });
};

export const patchContactController = async (req, res) => {
  const { contactId } = req.params;
  const payload = getContactPayload(req.body);
  const contact = await updateContact(contactId, payload);

  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  res.status(200).json({
    status: 200,
    message: 'Successfully patched a contact!',
    data: contact,
  });
};

export const deleteContactController = async (req, res) => {
  const { contactId } = req.params;
  const contact = await deleteContact(contactId);

  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  res.status(204).send();
};
