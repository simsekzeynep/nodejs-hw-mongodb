const parseContactType = (value) =>
  ['work', 'home', 'personal'].includes(value) ? value : undefined;

const parseBoolean = (value) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
};

export const parseFilterParams = ({ type, isFavourite }) => ({
  contactType: parseContactType(type),
  isFavourite: parseBoolean(isFavourite),
});
