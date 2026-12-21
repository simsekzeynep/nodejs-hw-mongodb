import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { setupServer } from '../src/server.js';
import { UsersCollection } from '../src/db/models/user.js';
import { SessionsCollection } from '../src/db/models/session.js';
import { ContactsCollection } from '../src/db/models/contact.js';
import { FIFTEEN_MINUTES, THIRTY_DAYS } from '../src/constants/index.js';
import {
  getAllContacts,
  getContactById,
  updateContact,
  deleteContact,
} from '../src/services/contacts.js';

let server;
let baseUrl;
const previousPort = process.env.PORT;
const alice = {
  name: 'Alice Test',
  email: 'alice@example.com',
  password: 'Training-only-password-A',
};
const bob = {
  name: 'Bob Test',
  email: 'bob@example.com',
  password: 'Training-only-password-B',
};
const newId = () => new Types.ObjectId().toString();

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

const request = (method, path, { body, token, cookie, authorization } = {}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  if (cookie) headers.Cookie = cookie;
  if (authorization !== undefined) headers.Authorization = authorization;
  return fetch(baseUrl + path, {
    method,
    headers,
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
};

const expectStatus = async (response, status, message) => {
  assert.equal(response.status, status);
  if (status === 204) {
    assert.equal(await response.text(), '');
    return;
  }
  const result = await response.json();
  assert.equal(result.status, status);
  if (message) {
    assert.equal(status >= 400 ? result.data.message : result.message, message);
  }
  return result;
};

const sessionCookies = (response) => {
  const headers = response.headers.getSetCookie();
  assert.equal(headers.length, 2);
  for (const cookie of headers) {
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /Path=\//i);
    if (process.env.NODE_ENV === 'production')
      assert.match(cookie, /; Secure/i);
  }
  assert.ok(headers.some((x) => x.startsWith('refreshToken=')));
  assert.ok(headers.some((x) => x.startsWith('sessionId=')));
  return headers.map((x) => x.split(';')[0]).join('; ');
};

const matches = (record, conditions) =>
  Object.entries(conditions).every(([key, value]) =>
    value && typeof value === 'object' && '$gt' in value
      ? record[key] > value.$gt
      : String(record[key]) === String(value),
  );

const mockDatabase = (t) => {
  const users = [];
  const sessions = [];
  const contacts = [];
  const find = (records, conditions) =>
    records.find((r) => matches(r, conditions)) ?? null;
  const remove = (records, conditions) => {
    const index = records.findIndex((r) => matches(r, conditions));
    return index < 0 ? null : records.splice(index, 1)[0];
  };
  const insert = (records, data) => {
    const record = {
      ...data,
      _id: newId(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    records.push(record);
    return record;
  };
  const duplicate = () =>
    Object.assign(new Error('Duplicate key'), { code: 11000 });

  t.mock.method(UsersCollection, 'findOne', (conditions) => {
    const result = Promise.resolve(find(users, conditions));
    result.select = (projection) => {
      assert.equal(projection, '+password');
      return result;
    };
    return result;
  });
  t.mock.method(UsersCollection, 'findById', async (id) => {
    const user = find(users, { _id: id });
    if (!user) return null;
    const { password: storedHash, ...safeUser } = user;
    assert.ok(storedHash);
    return safeUser;
  });
  t.mock.method(UsersCollection, 'create', async (data) => {
    if (find(users, { email: data.email })) throw duplicate();
    return insert(users, data);
  });
  t.mock.method(SessionsCollection, 'findOne', async (conditions) =>
    find(sessions, conditions),
  );
  t.mock.method(SessionsCollection, 'create', async (data) => {
    if (find(sessions, { userId: data.userId })) throw duplicate();
    return insert(sessions, data);
  });
  t.mock.method(SessionsCollection, 'deleteMany', async (conditions) => {
    let deletedCount = 0;
    while (remove(sessions, conditions)) deletedCount++;
    return { deletedCount };
  });
  t.mock.method(SessionsCollection, 'findOneAndDelete', async (conditions) =>
    remove(sessions, conditions),
  );
  t.mock.method(SessionsCollection, 'deleteOne', async (conditions) => {
    return { deletedCount: Number(Boolean(remove(sessions, conditions))) };
  });
  t.mock.method(ContactsCollection, 'create', async (data) =>
    insert(contacts, { isFavourite: false, ...data }),
  );
  t.mock.method(ContactsCollection, 'findOne', async (conditions) =>
    find(contacts, conditions),
  );
  t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async (conditions, { $set }) => {
      const document = find(contacts, conditions);
      if (document) Object.assign(document, $set);
      return document;
    },
  );
  t.mock.method(ContactsCollection, 'findOneAndDelete', async (conditions) =>
    remove(contacts, conditions),
  );
  t.mock.method(ContactsCollection, 'countDocuments', (conditions) => ({
    exec: async () => contacts.filter((x) => matches(x, conditions)).length,
  }));
  t.mock.method(ContactsCollection, 'find', (conditions) => {
    let sorted = contacts.filter((x) => matches(x, conditions));
    const q = {
      sort(sort) {
        sorted.sort((a, b) => {
          for (const [key, direction] of Object.entries(sort)) {
            if (a[key] === b[key]) continue;
            return (a[key] < b[key] ? -1 : 1) * (direction === 'desc' ? -1 : 1);
          }
          return 0;
        });
        return q;
      },
      skip(count) {
        sorted = sorted.slice(count);
        return q;
      },
      limit(count) {
        sorted = sorted.slice(0, count);
        return q;
      },
      exec: async () => sorted,
    };
    return q;
  });
  return { users, sessions, contacts };
};

const register = async (body = alice) =>
  (
    await expectStatus(
      await request('POST', '/auth/register', { body }),
      201,
      'Successfully registered a user!',
    )
  ).data;

const login = async ({ email, password } = alice) => {
  const response = await request('POST', '/auth/login', {
    body: { email, password },
  });
  const cookie = sessionCookies(response);
  const { data } = await expectStatus(
    response,
    200,
    'Successfully logged in an user!',
  );
  assert.deepEqual(Object.keys(data), ['accessToken']);
  return { token: data.accessToken, cookie };
};

const refresh = async (cookie) => {
  const response = await request('POST', '/auth/refresh', { cookie });
  const newCookie = sessionCookies(response);
  const { data } = await expectStatus(
    response,
    200,
    'Successfully refreshed a session!',
  );
  assert.deepEqual(Object.keys(data), ['accessToken']);
  return { token: data.accessToken, cookie: newCookie };
};

test('User and Session schemas enforce required fields, dates, email and safe JSON', async () => {
  const user = new UsersCollection({ ...alice, email: ' ALICE@example.com ' });
  await user.validate();
  assert.equal(user.email, alice.email);
  assert.equal('password' in user.toJSON(), false);
  assert.equal(UsersCollection.schema.path('email').options.unique, true);
  for (const field of ['createdAt', 'updatedAt']) {
    assert.equal(UsersCollection.schema.path(field).instance, 'Date');
  }
  await assert.rejects(
    new UsersCollection({ name: 'A', email: 'invalid' }).validate(),
    (err) => Boolean(err.errors.email && err.errors.password),
  );
  const session = new SessionsCollection({
    userId: user._id.toString(),
    accessToken: 'a',
    refreshToken: 'b',
    accessTokenValidUntil: new Date(),
    refreshTokenValidUntil: new Date(),
  });
  await session.validate();
  assert.equal(SessionsCollection.schema.path('userId').instance, 'String');
  assert.equal(SessionsCollection.schema.path('userId').options.unique, true);
  for (const field of ['accessTokenValidUntil', 'refreshTokenValidUntil']) {
    assert.equal(SessionsCollection.schema.path(field).instance, 'Date');
  }
  await assert.rejects(new SessionsCollection().validate(), (err) =>
    [
      'userId',
      'accessToken',
      'refreshToken',
      'accessTokenValidUntil',
      'refreshTokenValidUntil',
    ].every((field) => Boolean(err.errors[field])),
  );
});

test('register hashes password, excludes it from response, and rejects duplicate email', async (t) => {
  const { users } = mockDatabase(t);
  const user = await register({ ...alice, email: ' ALICE@example.com ' });
  assert.deepEqual(Object.keys(user).sort(), [
    '_id',
    'createdAt',
    'email',
    'name',
    'updatedAt',
  ]);
  assert.equal(user.email, alice.email);
  assert.notEqual(users[0].password, alice.password);
  assert.ok(await bcrypt.compare(alice.password, users[0].password));
  await expectStatus(
    await request('POST', '/auth/register', { body: alice }),
    409,
    'Email in use',
  );
  assert.equal(users.length, 1);
});

test('concurrent duplicate register yields 201 and 409', async (t) => {
  mockDatabase(t);
  const responses = await Promise.all([
    request('POST', '/auth/register', { body: alice }),
    request('POST', '/auth/register', { body: alice }),
  ]);
  assert.deepEqual(responses.map((x) => x.status).sort(), [201, 409]);
});

test('register and login reject invalid input before querying the database', async (t) => {
  const find = t.mock.method(UsersCollection, 'findOne', () => {
    throw new Error('Unexpected query');
  });
  for (const body of [
    {},
    { ...alice, email: 'invalid' },
    { ...alice, password: '' },
    { ...alice, password: 'ö'.repeat(37) },
    { ...alice, role: 'admin' },
    { ...alice, name: 42 },
  ]) {
    await expectStatus(await request('POST', '/auth/register', { body }), 400);
  }
  for (const body of [
    {},
    { email: alice.email },
    { email: 'invalid', password: 'test' },
    { email: alice.email, password: 123 },
  ]) {
    await expectStatus(await request('POST', '/auth/login', { body }), 400);
  }
  assert.equal(find.mock.callCount(), 0);
});

test('login returns same 401 for a missing account and wrong password', async (t) => {
  const { sessions } = mockDatabase(t);
  await register();
  for (const body of [
    { email: bob.email, password: bob.password },
    { email: alice.email, password: 'incorrect' },
  ]) {
    await expectStatus(
      await request('POST', '/auth/login', { body }),
      401,
      'Invalid email or password',
    );
  }
  assert.equal(sessions.length, 0);
});

test('login creates a session with exact 15-minute and 30-day validity, rotates old session', async (t) => {
  const { sessions } = mockDatabase(t);
  const user = await register();
  const before = Date.now();
  const first = await login();
  assert.equal(sessions.length, 1);
  const [session] = sessions;
  assert.equal(session.userId, user._id);
  assert.equal(session.accessToken, first.token);
  assert.equal(Buffer.from(session.accessToken, 'base64').length, 30);
  assert.equal(Buffer.from(session.refreshToken, 'base64').length, 30);
  assert.ok(
    session.accessTokenValidUntil.getTime() >= before + FIFTEEN_MINUTES,
  );
  assert.ok(
    session.accessTokenValidUntil.getTime() <= Date.now() + FIFTEEN_MINUTES,
  );
  assert.equal(
    session.refreshTokenValidUntil - session.accessTokenValidUntil,
    THIRTY_DAYS - FIFTEEN_MINUTES,
  );
  const second = await login();
  assert.equal(sessions.length, 1);
  assert.notEqual(sessions[0]._id, session._id);
  assert.notEqual(second.token, first.token);
  await expectStatus(
    await request('GET', '/contacts', { token: first.token }),
    401,
    'Session not found',
  );
  await expectStatus(
    await request('GET', '/contacts', { token: second.token }),
    200,
  );
  await expectStatus(
    await request('POST', '/auth/refresh', { cookie: first.cookie }),
    401,
    'Session not found',
  );
});

test('all contacts routes reject missing authorization, malformed and unknown tokens', async (t) => {
  mockDatabase(t);
  const id = newId();
  for (const [method, path] of [
    ['GET', '/contacts'],
    ['GET', '/contacts/' + id],
    ['POST', '/contacts'],
    ['PATCH', '/contacts/' + id],
    ['DELETE', '/contacts/' + id],
  ]) {
    await expectStatus(
      await request(method, path),
      401,
      'Please provide Authorization header',
    );
  }
  for (const authorization of ['Basic abc', 'Bearer', 'Bearer abc extra']) {
    await expectStatus(
      await request('GET', '/contacts', { authorization }),
      401,
      'Auth header should be of type Bearer',
    );
  }
  await expectStatus(
    await request('GET', '/contacts', { token: 'unknown' }),
    401,
    'Session not found',
  );
});

test('expired access token returns exact 401 and does not query user or contacts', async (t) => {
  const { sessions } = mockDatabase(t);
  await register();
  const { token, cookie } = await login();
  sessions[0].accessTokenValidUntil = new Date(Date.now() - 1);
  const beforeUserCalls = UsersCollection.findById.mock.callCount();
  const beforeContactCalls = ContactsCollection.find.mock.callCount();
  await expectStatus(
    await request('GET', '/contacts', { token }),
    401,
    'Access token expired',
  );
  assert.equal(UsersCollection.findById.mock.callCount(), beforeUserCalls);
  assert.equal(ContactsCollection.find.mock.callCount(), beforeContactCalls);
  const rotated = await refresh(cookie);
  await expectStatus(
    await request('GET', '/contacts', { token: rotated.token }),
    200,
  );
});

test('session whose user is missing is rejected', async (t) => {
  const { users } = mockDatabase(t);
  await register();
  const { token } = await login();
  users.length = 0;
  await expectStatus(
    await request('GET', '/contacts', { token }),
    401,
    'User not found',
  );
});

test('refresh consumes old session, rejects replay and updates both cookies', async (t) => {
  const { sessions } = mockDatabase(t);
  await register();
  const first = await login();
  const previous = sessions[0];
  const current = await refresh(first.cookie);
  assert.equal(sessions.length, 1);
  assert.notEqual(sessions[0]._id, previous._id);
  assert.notEqual(sessions[0].refreshToken, previous.refreshToken);
  assert.notEqual(current.token, first.token);
  await expectStatus(
    await request('GET', '/contacts', { token: first.token }),
    401,
  );
  await expectStatus(
    await request('POST', '/auth/refresh', { cookie: first.cookie }),
    401,
  );
  await expectStatus(
    await request('GET', '/contacts', { token: current.token }),
    200,
  );
});

test('refresh rejects missing, malformed, mismatched or expired cookies', async (t) => {
  const { sessions } = mockDatabase(t);
  await register();
  const { cookie } = await login();
  for (const wrongCookie of [
    '',
    'sessionId=invalid; refreshToken=test',
    'sessionId=' + sessions[0]._id + '; refreshToken=wrong',
  ]) {
    await expectStatus(
      await request('POST', '/auth/refresh', { cookie: wrongCookie }),
      401,
      'Session not found',
    );
  }
  sessions[0].refreshTokenValidUntil = new Date(Date.now() - 1);
  await expectStatus(
    await request('POST', '/auth/refresh', { cookie }),
    401,
    'Session token expired',
  );
});

test('concurrent refresh attempts can consume a session only once', async (t) => {
  const { sessions } = mockDatabase(t);
  await register();
  const { cookie } = await login();
  const results = await Promise.all([
    request('POST', '/auth/refresh', { cookie }),
    request('POST', '/auth/refresh', { cookie }),
  ]);
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 401]);
  assert.equal(sessions.length, 1);
});

test('logout verifies both cookies, clears them, revokes access and refresh', async (t) => {
  const { sessions } = mockDatabase(t);
  await register();
  const { token, cookie } = await login();
  await expectStatus(
    await request('POST', '/auth/logout', {
      cookie: 'sessionId=' + sessions[0]._id + '; refreshToken=wrong',
    }),
    204,
  );
  assert.equal(sessions.length, 1);
  const response = await request('POST', '/auth/logout', { cookie });
  const cleared = response.headers.getSetCookie();
  assert.equal(cleared.length, 2);
  assert.ok(cleared.some((x) => x.startsWith('sessionId=;')));
  assert.ok(cleared.some((x) => x.startsWith('refreshToken=;')));
  await expectStatus(response, 204);
  assert.equal(sessions.length, 0);
  await expectStatus(await request('GET', '/contacts', { token }), 401);
  await expectStatus(await request('POST', '/auth/refresh', { cookie }), 401);
  await expectStatus(await request('POST', '/auth/logout'), 204);
});

test('two accounts can only access own contacts, including filtered counts and mutations', async (t) => {
  const { contacts } = mockDatabase(t);
  const userA = await register();
  const userB = await register(bob);
  const a = await login();
  const b = await login(bob);
  const body = {
    name: 'Private Contact',
    phoneNumber: '5550000000',
    contactType: 'work',
    isFavourite: true,
  };
  const { data: contactA } = await expectStatus(
    await request('POST', '/contacts', { token: a.token, body }),
    201,
  );
  const { data: contactB } = await expectStatus(
    await request('POST', '/contacts', {
      token: b.token,
      body: { ...body, name: 'Other Contact' },
    }),
    201,
  );
  assert.equal(contactA.userId, userA._id);
  assert.equal(contactB.userId, userB._id);
  // Old, unowned documents must not be returned by either user's queries.
  contacts.push({ ...body, _id: newId() });

  for (const [session, contact, other] of [
    [a, contactA, contactB],
    [b, contactB, contactA],
  ]) {
    const { data } = await expectStatus(
      await request(
        'GET',
        '/contacts?type=work&isFavourite=true&perPage=1&userId=' + other.userId,
        { token: session.token },
      ),
      200,
    );
    assert.deepEqual(
      data.data.map((x) => x._id),
      [contact._id],
    );
    assert.equal(data.totalItems, 1);
    assert.equal(data.totalPages, 1);
    await expectStatus(
      await request('GET', '/contacts/' + contact._id, {
        token: session.token,
      }),
      200,
    );
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      await expectStatus(
        await request(method, '/contacts/' + other._id, {
          token: session.token,
          ...(method === 'PATCH' && { body: { name: 'Malicious Update' } }),
        }),
        404,
        'Contact not found',
      );
    }
  }
  await expectStatus(
    await request('POST', '/contacts', {
      token: a.token,
      body: { ...body, userId: userB._id },
    }),
    400,
  );
  await expectStatus(
    await request('PATCH', '/contacts/' + contactA._id, {
      token: a.token,
      body: { userId: userB._id },
    }),
    400,
  );
  assert.equal(contacts[0].name, body.name);
  assert.equal(contacts[1].name, 'Other Contact');
  await expectStatus(
    await request('PATCH', '/contacts/' + contactA._id, {
      token: a.token,
      body: { isFavourite: false },
    }),
    200,
  );
  assert.equal(contacts[0].isFavourite, false);
  await expectStatus(
    await request('DELETE', '/contacts/' + contactA._id, { token: a.token }),
    204,
  );
  assert.ok(contacts.some((x) => x._id === contactB._id));
});

test('contacts services fail closed without a valid user ID', async (t) => {
  const database = t.mock.method(ContactsCollection, 'find', () => {
    throw new Error('Unexpected unscoped query');
  });
  for (const promise of [
    getAllContacts(),
    getAllContacts({ userId: 'invalid' }),
    getContactById(newId()),
    updateContact(newId(), {}),
    deleteContact(newId()),
  ])
    await assert.rejects(promise, (err) => err.status === 401);
  assert.equal(database.mock.callCount(), 0);
});

test('production login and logout use Secure cookies', async (t) => {
  const old = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  t.after(() => {
    if (old === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = old;
  });
  mockDatabase(t);
  await register();
  const { cookie } = await login();
  const response = await request('POST', '/auth/logout', { cookie });
  for (const cleared of response.headers.getSetCookie()) {
    assert.match(cleared, /; Secure/i);
  }
  await expectStatus(response, 204);
});

test('unexpected production errors do not reveal internal database messages', async (t) => {
  const old = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  t.after(() => {
    if (old === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = old;
  });
  t.mock.method(UsersCollection, 'findOne', () => {
    throw new Error('Private internal database details');
  });
  const response = await request('POST', '/auth/register', { body: alice });
  const result = await response.json();
  assert.equal(response.status, 500);
  assert.equal(result.data, 'Internal server error');
});
