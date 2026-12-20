import { SORT_ORDER } from '../constants/index.js';

const sortFields = [
  '_id',
  'name',
  'phoneNumber',
  'email',
  'isFavourite',
  'contactType',
  'createdAt',
  'updatedAt',
];

export const parseSortParams = ({ sortBy, sortOrder }) => ({
  sortBy: sortFields.includes(sortBy) ? sortBy : '_id',
  sortOrder: Object.values(SORT_ORDER).includes(sortOrder)
    ? sortOrder
    : SORT_ORDER.ASC,
});
