import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePaginationParams } from '../src/utils/parsePaginationParams.js';
import { calculatePaginationData } from '../src/utils/calculatePaginationData.js';
import { parseSortParams } from '../src/utils/parseSortParams.js';
import { parseFilterParams } from '../src/utils/parseFilterParams.js';

test('parsePaginationParams accepts positive integers and safely defaults invalid inputs', () => {
  assert.deepEqual(parsePaginationParams({ page: '2', perPage: '4' }), {
    page: 2,
    perPage: 4,
  });
  for (const value of [
    undefined,
    '0',
    '-1',
    '2.5',
    '2x',
    '',
    '1e6',
    ['2', '3'],
    {},
    '9007199254740992',
  ]) {
    assert.deepEqual(parsePaginationParams({ page: value, perPage: value }), {
      page: 1,
      perPage: 10,
    });
  }
  assert.deepEqual(
    parsePaginationParams({ page: '9007199254740991', perPage: '10' }),
    { page: 1, perPage: 10 },
  );
});

test('calculatePaginationData handles partial, full, out-of-range and empty pages', () => {
  assert.deepEqual(calculatePaginationData(6, 4, 2), {
    page: 2,
    perPage: 4,
    totalItems: 6,
    totalPages: 2,
    hasPreviousPage: true,
    hasNextPage: false,
  });
  assert.equal(calculatePaginationData(6, 4, 1).hasNextPage, true);
  assert.equal(calculatePaginationData(6, 4, 3).hasNextPage, false);
  assert.deepEqual(calculatePaginationData(0, 4, 1), {
    page: 1,
    perPage: 4,
    totalItems: 0,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  });
});

test('parseSortParams allows known fields and directions only', () => {
  assert.deepEqual(parseSortParams({ sortBy: 'name', sortOrder: 'desc' }), {
    sortBy: 'name',
    sortOrder: 'desc',
  });
  assert.deepEqual(
    parseSortParams({ sortBy: ['name'], sortOrder: 'invalid' }),
    { sortBy: '_id', sortOrder: 'asc' },
  );
});

test('parseFilterParams keeps false, maps type, ignores invalid or repeated values', () => {
  assert.deepEqual(parseFilterParams({ type: 'home', isFavourite: 'false' }), {
    contactType: 'home',
    isFavourite: false,
  });
  assert.deepEqual(
    parseFilterParams({ type: 'personal', isFavourite: 'true' }),
    { contactType: 'personal', isFavourite: true },
  );
  assert.deepEqual(parseFilterParams({ type: ['work'], isFavourite: '0' }), {
    contactType: undefined,
    isFavourite: undefined,
  });
});
