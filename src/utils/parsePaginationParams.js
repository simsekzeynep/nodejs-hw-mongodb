const parseNumber = (value, defaultValue) => {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return defaultValue;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : defaultValue;
};

export const parsePaginationParams = (query) => {
  const parsedPage = parseNumber(query.page, 1);
  const parsedPerPage = parseNumber(query.perPage, 10);
  const perPage = parsedPerPage <= 2147483647 ? parsedPerPage : 10;
  const page = Number.isSafeInteger((parsedPage - 1) * perPage)
    ? parsedPage
    : 1;

  return { page, perPage };
};
