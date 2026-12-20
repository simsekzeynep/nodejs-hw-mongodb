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
  assert.deepEqual(await response.json(), { message: 'Contact not found' });
});

test('Unknown route returns 404', async () => {
  const response = await fetch(`${baseUrl}/unknown`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { message: 'Not found' });
});

test('Database error returns 500 without exposing details', async (t) => {
  t.mock.method(ContactsCollection, 'find', async () => {
    throw new Error('Test database failure');
  });
  const response = await fetch(`${baseUrl}/contacts`);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { message: 'Internal server error' });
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
