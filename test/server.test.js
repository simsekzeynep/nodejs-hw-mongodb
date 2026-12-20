import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setupServer } from '../src/server.js';
import { ContactsCollection } from '../src/db/models/contact.js';

const contact = {
  _id: '676000000000000000000001',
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

test('GET /contacts returns contacts', async (t) => {
  t.mock.method(ContactsCollection, 'find', async () => [contact]);
  const response = await fetch(`${baseUrl}/contacts`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 200,
    message: 'Successfully found contacts!',
    data: [contact],
  });
});

test('GET /contacts returns an empty array for an empty collection', async (t) => {
  t.mock.method(ContactsCollection, 'find', async () => []);
  const response = await fetch(`${baseUrl}/contacts`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 200,
    message: 'Successfully found contacts!',
    data: [],
  });
});

test('GET /contacts/:contactId returns the requested contact', async (t) => {
  t.mock.method(ContactsCollection, 'findById', async (id) => {
    assert.equal(id, contact._id);
    return contact;
  });
  const response = await fetch(`${baseUrl}/contacts/${contact._id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 200,
    message: `Successfully found contact with id ${contact._id}!`,
    data: contact,
  });
});

test('GET /contacts/:contactId returns 404 for a missing contact', async (t) => {
  t.mock.method(ContactsCollection, 'findById', async () => null);
  const response = await fetch(`${baseUrl}/contacts/676000000000000000000099`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    status: 404,
    message: 'NotFoundError',
    data: { message: 'Contact not found' },
  });
});

test('Unknown route returns 404', async () => {
  const response = await fetch(`${baseUrl}/unknown`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    status: 404,
    message: 'NotFoundError',
    data: { message: 'Route not found' },
  });
});

test('Database error returns the homework 500 response', async (t) => {
  t.mock.method(ContactsCollection, 'find', async () => {
    throw new Error('Test database failure');
  });
  const response = await fetch(`${baseUrl}/contacts`);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    status: 500,
    message: 'Something went wrong',
    data: 'Test database failure',
  });
});

test('Contact model enforces required fields, defaults and enum', async () => {
  const valid = new ContactsCollection({ name: 'Example', phoneNumber: '123' });
  await valid.validate();
  assert.equal(valid.isFavourite, false);
  assert.equal(valid.contactType, 'personal');
  assert.equal(ContactsCollection.collection.name, 'contacts');
  assert.equal(ContactsCollection.schema.path('createdAt').instance, 'Date');
  assert.equal(ContactsCollection.schema.path('updatedAt').instance, 'Date');

  const invalid = new ContactsCollection({ contactType: 'other' });
  await assert.rejects(invalid.validate(), (error) => {
    assert.ok(error.errors.name);
    assert.ok(error.errors.phoneNumber);
    assert.ok(error.errors.contactType);
    return true;
  });
});

const requestJson = (method, path, body) =>
  fetch(`${baseUrl}${path}`, {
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
  const created = { ...payload, _id: contact._id, isFavourite: false };

  t.mock.method(ContactsCollection, 'create', async (data) => {
    assert.deepEqual(data, payload);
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
    assert.equal((await response.json()).data.message, `${field} is required`);
  }
  assert.equal(create.mock.callCount(), 0);
});

test('PATCH updates specified fields only and returns the updated document', async (t) => {
  const updated = { ...contact, isFavourite: true };
  t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async (filter, update, options) => {
      assert.deepEqual(filter, { _id: contact._id });
      assert.deepEqual(update, { $set: { isFavourite: true } });
      assert.deepEqual(options, { new: true, runValidators: true });
      return updated;
    },
  );

  const response = await requestJson('PATCH', `/contacts/${contact._id}`, {
    isFavourite: true,
    _id: 'ignored',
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
      assert.deepEqual(filter, { _id: missingId });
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
    assert.deepEqual(filter, { _id: contact._id });
    return contact;
  });
  const response = await fetch(`${baseUrl}/contacts/${contact._id}`, {
    method: 'DELETE',
  });
  assert.equal(response.status, 204);
  assert.equal(await response.text(), '');
});

test('DELETE returns 404 for a missing contact', async (t) => {
  t.mock.method(ContactsCollection, 'findOneAndDelete', async () => null);
  const response = await fetch(`${baseUrl}/contacts/676000000000000000000099`, {
    method: 'DELETE',
  });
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
  const response = await fetch(`${baseUrl}/contacts`, {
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
