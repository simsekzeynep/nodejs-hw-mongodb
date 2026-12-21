import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setupServer } from '../src/server.js';
import { ContactsCollection } from '../src/db/models/contact.js';
import { UsersCollection } from '../src/db/models/user.js';
import { SessionsCollection } from '../src/db/models/session.js';

const userId = '676000000000000000000010';
const token = 'test-access-token';

const contact = {
  _id: '676000000000000000000001',
  userId,
  name: 'Test Contact',
  phoneNumber: '+90 555 000 00 00',
  email: 'test@example.com',
  isFavourite: false,
  contactType: 'personal',
};
let server;
let baseUrl;
const previousPort = process.env.PORT;

before(async () => {
  process.env.PORT = '0';
  server = setupServer();
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (previousPort === undefined) delete process.env.PORT;
  else process.env.PORT = previousPort;
  if (server) await new Promise((resolve) => server.close(resolve));
});

beforeEach((t) => {
  t.mock.method(SessionsCollection, 'findOne', async ({ accessToken }) =>
    accessToken === token
      ? { userId, accessTokenValidUntil: new Date(Date.now() + 60000) }
      : null,
  );
  t.mock.method(UsersCollection, 'findById', async (id) =>
    id === userId ? { _id: userId } : null,
  );
});

const authFetch = (url, options = {}) =>
  fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: 'Bearer ' + token },
  });

const mockList = (t, records = [contact]) => {
  const matches = (conditions) =>
    records.filter((record) =>
      Object.entries(conditions).every(([key, value]) => record[key] === value),
    );
  const count = t.mock.method(
    ContactsCollection,
    'countDocuments',
    (conditions) => ({
      exec: async () => matches(conditions).length,
    }),
  );
  const observed = {};
  const find = t.mock.method(ContactsCollection, 'find', (conditions) => {
    observed.conditions = conditions;
    const query = {
      sort(sort) {
        observed.sort = sort;
        return query;
      },
      skip(skip) {
        observed.skip = skip;
        return query;
      },
      limit(limit) {
        observed.limit = limit;
        return query;
      },
      async exec() {
        const entries = Object.entries(observed.sort);
        const sorted = matches(conditions).sort((a, b) => {
          for (const [key, direction] of entries) {
            if (a[key] === b[key]) continue;
            const order = a[key] < b[key] ? -1 : 1;
            return direction === 'desc' ? -order : order;
          }
          return 0;
        });
        return sorted.slice(observed.skip, observed.skip + observed.limit);
      },
    };
    return query;
  });
  return { observed, count, find };
};

test('GET /contacts returns contacts and default pagination', async (t) => {
  const { observed, count, find } = mockList(t);
  const response = await authFetch(`${baseUrl}/contacts`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 200,
    message: 'Successfully found contacts!',
    data: {
      data: [contact],
      page: 1,
      perPage: 10,
      totalItems: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    },
  });
  assert.deepEqual(observed, {
    conditions: { userId },
    sort: { _id: 'asc' },
    skip: 0,
    limit: 10,
  });
  assert.deepEqual(count.mock.calls[0].arguments, find.mock.calls[0].arguments);
});

test('GET /contacts returns an empty page with totalPages 1', async (t) => {
  mockList(t, []);
  const response = await authFetch(`${baseUrl}/contacts?page=2`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 200,
    message: 'Successfully found contacts!',
    data: {
      data: [],
      page: 2,
      perPage: 10,
      totalItems: 0,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    },
  });
});

const records = [
  {
    ...contact,
    _id: '676000000000000000000003',
    name: 'Cem',
    contactType: 'work',
    isFavourite: true,
  },
  {
    ...contact,
    _id: '676000000000000000000002',
    name: 'Ada',
    contactType: 'work',
    isFavourite: false,
  },
  {
    ...contact,
    _id: '676000000000000000000004',
    name: 'Deniz',
    contactType: 'home',
    isFavourite: false,
  },
  {
    ...contact,
    _id: '676000000000000000000001',
    name: 'Bora',
    contactType: 'work',
    isFavourite: false,
  },
  {
    ...contact,
    _id: '676000000000000000000005',
    name: 'Ece',
    contactType: 'personal',
    isFavourite: true,
  },
];

test('GET /contacts page, perPage and metadata match the selected page', async (t) => {
  const { observed } = mockList(t, records);
  const response = await authFetch(`${baseUrl}/contacts?page=2&perPage=2`);
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(
    data.data.map((x) => x.name),
    ['Cem', 'Deniz'],
  );
  assert.deepEqual(
    { ...data, data: undefined },
    {
      data: undefined,
      page: 2,
      perPage: 2,
      totalItems: 5,
      totalPages: 3,
      hasPreviousPage: true,
      hasNextPage: true,
    },
  );
  assert.equal(observed.skip, 2);
  assert.equal(observed.limit, 2);
});

test('GET /contacts last and out-of-range pages have no next page', async (t) => {
  mockList(t, records);
  for (const [page, names] of [
    [3, ['Ece']],
    [4, []],
  ]) {
    const response = await authFetch(
      `${baseUrl}/contacts?page=${page}&perPage=2`,
    );
    const { data } = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.page, page);
    assert.deepEqual(
      data.data.map((x) => x.name),
      names,
    );
    assert.equal(data.hasNextPage, false);
    assert.equal(data.hasPreviousPage, true);
  }
});

test('GET /contacts sorts by name ascending and descending', async (t) => {
  const { observed } = mockList(t, records);
  for (const [order, names] of [
    ['asc', ['Ada', 'Bora', 'Cem', 'Deniz', 'Ece']],
    ['desc', ['Ece', 'Deniz', 'Cem', 'Bora', 'Ada']],
  ]) {
    const response = await authFetch(
      `${baseUrl}/contacts?sortBy=name&sortOrder=${order}`,
    );
    const { data } = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(
      data.data.map((x) => x.name),
      names,
    );
    assert.deepEqual(observed.sort, { name: order, _id: 'asc' });
  }
});

test('GET /contacts combines type, false favourite filter, sort and pagination', async (t) => {
  const { observed, count, find } = mockList(t, records);
  const response = await authFetch(
    `${baseUrl}/contacts?type=work&isFavourite=false&sortBy=name&sortOrder=desc&page=2&perPage=1`,
  );
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(
    data.data.map((x) => x.name),
    ['Ada'],
  );
  assert.deepEqual(observed.conditions, {
    userId,
    contactType: 'work',
    isFavourite: false,
  });
  assert.deepEqual(count.mock.calls[0].arguments, find.mock.calls[0].arguments);
  assert.equal(data.totalItems, 2);
  assert.equal(data.totalPages, 2);
  assert.equal(data.hasPreviousPage, true);
  assert.equal(data.hasNextPage, false);
});

test('GET /contacts filters true favourites and no-match combinations', async (t) => {
  mockList(t, records);
  let response = await authFetch(`${baseUrl}/contacts?isFavourite=true`);
  let { data } = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(
    data.data.map((x) => x.name),
    ['Cem', 'Ece'],
  );
  assert.equal(data.totalItems, 2);
  response = await authFetch(`${baseUrl}/contacts?isFavourite=true&type=home`);
  ({ data } = await response.json());
  assert.equal(response.status, 200);
  assert.deepEqual(data.data, []);
  assert.equal(data.totalItems, 0);
  assert.equal(data.totalPages, 1);
  assert.equal(data.hasPreviousPage, false);
  assert.equal(data.hasNextPage, false);
});

test('GET /contacts ignores invalid query options and duplicate values', async (t) => {
  const { observed } = mockList(t, records);
  const response = await authFetch(
    `${baseUrl}/contacts?page=0&perPage=2abc&sortBy=unknown&sortOrder=sideways&type=invalid&isFavourite=true&isFavourite=false`,
  );
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.page, 1);
  assert.equal(data.perPage, 10);
  assert.deepEqual(observed.conditions, { userId });
  assert.deepEqual(observed.sort, { _id: 'asc' });
});

test('GET /contacts/:contactId returns the requested contact', async (t) => {
  t.mock.method(ContactsCollection, 'findOne', async (filter) => {
    assert.deepEqual(filter, { _id: contact._id, userId });
    return contact;
  });
  const response = await authFetch(`${baseUrl}/contacts/${contact._id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 200,
    message: `Successfully found contact with id ${contact._id}!`,
    data: contact,
  });
});

test('GET /contacts/:contactId returns 404 for a missing contact', async (t) => {
  t.mock.method(ContactsCollection, 'findOne', async () => null);
  const response = await authFetch(
    `${baseUrl}/contacts/676000000000000000000099`,
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    status: 404,
    message: 'NotFoundError',
    data: { message: 'Contact not found' },
  });
});

test('Unknown route returns 404', async () => {
  const response = await authFetch(`${baseUrl}/unknown`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    status: 404,
    message: 'NotFoundError',
    data: { message: 'Route not found' },
  });
});

test('Database error returns the homework 500 response', async (t) => {
  t.mock.method(ContactsCollection, 'countDocuments', () => ({
    exec: async () => {
      throw new Error('Test database failure');
    },
  }));
  t.mock.method(ContactsCollection, 'find', () => {
    const q = {
      sort: () => q,
      skip: () => q,
      limit: () => q,
      exec: async () => [],
    };
    return q;
  });
  const response = await authFetch(`${baseUrl}/contacts`);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    status: 500,
    message: 'Something went wrong',
    data: 'Test database failure',
  });
});

test('Contact model enforces required fields, defaults and enum', async () => {
  const valid = new ContactsCollection({
    name: 'Example',
    phoneNumber: '123',
    userId,
  });
  await valid.validate();
  assert.equal(valid.isFavourite, false);
  assert.equal(valid.contactType, 'personal');
  assert.equal(ContactsCollection.collection.name, 'contacts');
  assert.equal(ContactsCollection.schema.path('createdAt').instance, 'Date');
  assert.equal(ContactsCollection.schema.path('updatedAt').instance, 'Date');

  const invalid = new ContactsCollection({ contactType: 'other' });
  await assert.rejects(invalid.validate(), (error) => {
    assert.ok(error.errors.userId);
    assert.ok(error.errors.name);
    assert.ok(error.errors.phoneNumber);
    assert.ok(error.errors.contactType);
    return true;
  });
});

const requestJson = (method, path, body) =>
  authFetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

test('POST /contacts creates a contact and returns 201', async (t) => {
  const payload = {
    name: 'New Test Contact',
    phoneNumber: '123456789',
    contactType: 'work',
  };
  const created = { ...payload, userId, _id: contact._id, isFavourite: false };

  t.mock.method(ContactsCollection, 'create', async (data) => {
    assert.deepEqual(data, { ...payload, userId });
    return created;
  });

  const response = await requestJson('POST', '/contacts', payload);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    status: 201,
    message: 'Successfully created a contact!',
    data: created,
  });
});

test('POST requires name, phoneNumber and contactType', async (t) => {
  const create = t.mock.method(ContactsCollection, 'create', async () => {
    throw new Error('Should not be called');
  });
  for (const field of ['name', 'phoneNumber', 'contactType']) {
    const payload = {
      name: 'Test',
      phoneNumber: '123',
      contactType: 'personal',
    };
    delete payload[field];
    const response = await requestJson('POST', '/contacts', payload);
    assert.equal(response.status, 400);
    assert.ok(
      (await response.json()).data.errors.some(
        (error) => error.path[0] === field && error.type === 'any.required',
      ),
    );
  }
  assert.equal(create.mock.callCount(), 0);
});

test('PATCH updates specified fields only and returns the updated document', async (t) => {
  const updated = { ...contact, isFavourite: true };
  t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async (filter, update, options) => {
      assert.deepEqual(filter, { _id: contact._id, userId });
      assert.deepEqual(update, { $set: { isFavourite: true } });
      assert.deepEqual(options, { new: true, runValidators: true });
      return updated;
    },
  );

  const response = await requestJson('PATCH', `/contacts/${contact._id}`, {
    isFavourite: true,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 200,
    message: 'Successfully patched a contact!',
    data: updated,
  });
});

test('PATCH returns 404 for a missing contact and does not upsert', async (t) => {
  const missingId = '676000000000000000000099';
  t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async (filter, update, options) => {
      assert.deepEqual(filter, { _id: missingId, userId });
      assert.notEqual(options.upsert, true);
      return null;
    },
  );
  const response = await requestJson('PATCH', `/contacts/${missingId}`, {
    name: 'Updated',
  });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    status: 404,
    message: 'NotFoundError',
    data: { message: 'Contact not found' },
  });
});

test('DELETE removes a contact and sends an empty 204 response', async (t) => {
  t.mock.method(ContactsCollection, 'findOneAndDelete', async (filter) => {
    assert.deepEqual(filter, { _id: contact._id, userId });
    return contact;
  });
  const response = await authFetch(`${baseUrl}/contacts/${contact._id}`, {
    method: 'DELETE',
  });
  assert.equal(response.status, 204);
  assert.equal(await response.text(), '');
});

test('DELETE returns 404 for a missing contact', async (t) => {
  t.mock.method(ContactsCollection, 'findOneAndDelete', async () => null);
  const response = await authFetch(
    `${baseUrl}/contacts/676000000000000000000099`,
    {
      method: 'DELETE',
    },
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    status: 404,
    message: 'NotFoundError',
    data: { message: 'Contact not found' },
  });
});

test('Malformed JSON produces a client error without calling the database', async (t) => {
  const create = t.mock.method(ContactsCollection, 'create', async () => {
    throw new Error('Should not be called');
  });
  const response = await authFetch(`${baseUrl}/contacts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"name":',
  });
  assert.equal(response.status, 400);
  assert.equal(create.mock.callCount(), 0);
});

test('A rejected write reaches the central error handler', async (t) => {
  t.mock.method(ContactsCollection, 'create', async () => {
    throw new Error('Test write failure');
  });
  const response = await requestJson('POST', '/contacts', {
    name: 'Test',
    phoneNumber: '123',
    contactType: 'personal',
  });
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    status: 500,
    message: 'Something went wrong',
    data: 'Test write failure',
  });
});

test('POST rejects invalid field types, lengths, enum and unknown keys before database access', async (t) => {
  const create = t.mock.method(ContactsCollection, 'create', async () => {
    throw new Error('Should not be called');
  });
  const valid = { name: 'Test', phoneNumber: '123', contactType: 'work' };
  for (const [key, value] of [
    ['name', 'ab'],
    ['name', 'a'.repeat(21)],
    ['name', 123],
    ['phoneNumber', '12'],
    ['phoneNumber', '9'.repeat(21)],
    ['phoneNumber', 123],
    ['email', 'ab'],
    ['email', 'a'.repeat(21)],
    ['email', 123],
    ['contactType', 'school'],
    ['isFavourite', 'false'],
    ['isFavourite', 0],
    ['_id', 'ignored'],
    ['userId', '676000000000000000000011'],
  ]) {
    const response = await requestJson('POST', '/contacts', {
      ...valid,
      [key]: value,
    });
    assert.equal(response.status, 400, key);
    const body = await response.json();
    assert.ok(
      body.data.errors.some((error) => error.path[0] === key),
      key,
    );
  }
  assert.equal(create.mock.callCount(), 0);
});

test('POST reports several errors in one response', async (t) => {
  const create = t.mock.method(ContactsCollection, 'create', async () => {
    throw new Error('Should not be called');
  });
  const response = await requestJson('POST', '/contacts', {
    name: 'a',
    phoneNumber: 'b',
    contactType: 'invalid',
  });
  assert.equal(response.status, 400);
  const { data } = await response.json();
  assert.deepEqual(data.errors.map((error) => error.path[0]).sort(), [
    'contactType',
    'name',
    'phoneNumber',
  ]);
  assert.equal(create.mock.callCount(), 0);
});

test('POST accepts boundary lengths, false boolean, and normalized strings', async (t) => {
  const payload = {
    name: 'a'.repeat(20),
    phoneNumber: '123',
    email: 'abc',
    isFavourite: false,
    contactType: 'home',
  };
  t.mock.method(ContactsCollection, 'create', async (data) => {
    assert.deepEqual(data, { ...payload, userId });
    return { ...data, _id: contact._id };
  });
  const response = await requestJson('POST', '/contacts', {
    ...payload,
    phoneNumber: ' 123 ',
  });
  assert.equal(response.status, 201);
});

test('PATCH rejects invalid body values and unknown keys before database access', async (t) => {
  const update = t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async () => {
      throw new Error('Should not be called');
    },
  );
  for (const payload of [
    { name: 'ab' },
    { phoneNumber: '0'.repeat(21) },
    { email: 123 },
    { contactType: 'invalid' },
    { isFavourite: 'true' },
    { _id: 'ignored' },
    { userId: '676000000000000000000011' },
  ]) {
    const response = await requestJson(
      'PATCH',
      `/contacts/${contact._id}`,
      payload,
    );
    assert.equal(response.status, 400);
    assert.ok((await response.json()).data.errors.length);
  }
  assert.equal(update.mock.callCount(), 0);
});

test('PATCH accepts false and does not require other fields', async (t) => {
  t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async (filter, update) => {
      assert.deepEqual(filter, { _id: contact._id, userId });
      assert.deepEqual(update, { $set: { isFavourite: false } });
      return contact;
    },
  );
  const response = await requestJson('PATCH', `/contacts/${contact._id}`, {
    isFavourite: false,
  });
  assert.equal(response.status, 200);
});

test('POST and PATCH reject missing JSON body', async (t) => {
  const create = t.mock.method(ContactsCollection, 'create', async () => {
    throw new Error('Unexpected create');
  });
  const update = t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async () => {
      throw new Error('Unexpected update');
    },
  );
  const post = await authFetch(`${baseUrl}/contacts`, { method: 'POST' });
  const patch = await authFetch(`${baseUrl}/contacts/${contact._id}`, {
    method: 'PATCH',
  });
  assert.equal(post.status, 400);
  assert.equal(patch.status, 400);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(update.mock.callCount(), 0);
});

test('GET, PATCH and DELETE reject malformed IDs before database access', async (t) => {
  const mocks = ['findOne', 'findOneAndUpdate', 'findOneAndDelete'].map(
    (method) =>
      t.mock.method(ContactsCollection, method, async () => {
        throw new Error('Should not be called');
      }),
  );
  const path = '/contacts/invalid-id';
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    const response =
      method === 'PATCH'
        ? await requestJson(method, path, { name: 'Valid name' })
        : await authFetch(`${baseUrl}${path}`, { method });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
      status: 404,
      message: 'NotFoundError',
      data: { message: 'Not found' },
    });
  }
  for (const mock of mocks) assert.equal(mock.mock.callCount(), 0);
});
