import createHttpError from 'http-errors';
import { isObjectIdOrHexString } from 'mongoose';
import { ContactsCollection } from '../db/models/contact.js';
import { SORT_ORDER } from '../constants/index.js';
import { calculatePaginationData } from '../utils/calculatePaginationData.js';

const ownedBy = (userId) => {
  if (!isObjectIdOrHexString(userId))
    throw createHttpError(401, 'Unauthorized');
  return { userId };
};

export const getAllContacts = async ({
  userId,
  page = 1,
  perPage = 10,
  sortBy = '_id',
  sortOrder = SORT_ORDER.ASC,
  filter = {},
} = {}) => {
  const conditions = ownedBy(userId);

  if (filter.contactType !== undefined) {
    conditions.contactType = filter.contactType;
  }

  if (filter.isFavourite !== undefined) {
    conditions.isFavourite = filter.isFavourite;
  }

  const sort = { [sortBy]: sortOrder };
  if (sortBy !== '_id') sort._id = SORT_ORDER.ASC;

  const [count, contacts] = await Promise.all([
    ContactsCollection.countDocuments(conditions).exec(),
    ContactsCollection.find(conditions)
      .sort(sort)
      .skip((page - 1) * perPage)
      .limit(perPage)
      .exec(),
  ]);

  return {
    data: contacts,
    ...calculatePaginationData(count, perPage, page),
  };
};

export const getContactById = async (contactId, userId) => {
  return await ContactsCollection.findOne({
    _id: contactId,
    ...ownedBy(userId),
  });
};

export const createContact = async (payload) => {
  return await ContactsCollection.create({
    ...payload,
    ...ownedBy(payload.userId),
  });
};

export const updateContact = async (contactId, payload, userId) => {
  return await ContactsCollection.findOneAndUpdate(
    { _id: contactId, ...ownedBy(userId) },
    { $set: payload },
    { new: true, runValidators: true },
  );
};

export const deleteContact = async (contactId, userId) => {
  return await ContactsCollection.findOneAndDelete({
    _id: contactId,
    ...ownedBy(userId),
  });
};
