import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { v2 as cloudinary } from 'cloudinary';
import { setupServer } from '../src/server.js';
import { UsersCollection } from '../src/db/models/user.js';
import { SessionsCollection } from '../src/db/models/session.js';
import { ContactsCollection } from '../src/db/models/contact.js';
import { createResetToken } from '../src/utils/resetToken.js';
import { TEMP_UPLOAD_DIR } from '../src/utils/uploadFiles.js';
import { MAX_PHOTO_SIZE } from '../src/constants/index.js';

const envValues = {
  PORT: '0',
  NODE_ENV: 'production',
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '2525',
  SMTP_USER: 'smtp-test',
  SMTP_PASSWORD: 'smtp-test-key',
  SMTP_FROM: 'sender@example.com',
  JWT_SECRET: 'test-only-secret-not-for-deployment',
  APP_DOMAIN: 'https://frontend.example.com/auth',
  CLOUD_NAME: 'test-cloud',
  API_KEY: 'test-key',
  API_SECRET: 'test-secret',
};
const originalEnv = Object.fromEntries(
  Object.keys(envValues).map((key) => [key, process.env[key]]),
);
const ID = '676000000000000000000010';
const OTHER = '676000000000000000000011';
const CID = '676000000000000000000001';
const OLD_PASSWORD = 'training-old-password';
const NEW_PASSWORD = 'training-new-password';
const ACCESS = 'training-access-token';
const REFRESH = 'training-refresh-token';
const sessionId = '676000000000000000000002';
const image = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB1sAAAAASUVORK5CYII=',
  'base64',
);

let server;
let baseUrl;
let user;
let session;
let contact;
let messages;
let uploaded;
let destroyed;

before(async () => {
  Object.assign(process.env, envValues);
  await fs.mkdir(TEMP_UPLOAD_DIR, { recursive: true });
  server = setupServer();
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const matches = (row, query) =>
  row && Object.entries(query).every(([k, v]) => String(row[k]) === String(v));

beforeEach(async (t) => {
  user = {
    _id: ID,
    name: '<test>',
    email: 'training@example.com',
    password: await bcrypt.hash(OLD_PASSWORD, 4),
  };
  session = {
    _id: sessionId,
    userId: ID,
    accessToken: ACCESS,
    refreshToken: REFRESH,
    accessTokenValidUntil: new Date(Date.now() + 60000),
    refreshTokenValidUntil: new Date(Date.now() + 60000),
  };
  contact = {
    _id: CID,
    userId: ID,
    name: 'Test Contact',
    phoneNumber: '5550000000',
    contactType: 'personal',
    isFavourite: true,
    photo: 'https://res.cloudinary.com/test/image/upload/old.png',
  };
  messages = [];
  uploaded = [];
  destroyed = [];

  t.mock.method(UsersCollection, 'findOne', (query) => {
    const row = matches(user, query) ? { ...user } : null;
    const promise = Promise.resolve(row);
    promise.select = (projection) => {
      assert.equal(projection, '+password');
      return promise;
    };
    return promise;
  });
  t.mock.method(UsersCollection, 'findById', async (id) =>
    user && user._id === id ? { _id: id } : null,
  );
  t.mock.method(UsersCollection, 'updateOne', async (query, { $set }) => {
    if (!matches(user, query)) return { matchedCount: 0 };
    Object.assign(user, $set);
    return { matchedCount: 1, modifiedCount: 1 };
  });
  t.mock.method(SessionsCollection, 'findOne', async (query) =>
    matches(session, query) ? session : null,
  );
  t.mock.method(SessionsCollection, 'deleteMany', async (query) => {
    if (!matches(session, query)) return { deletedCount: 0 };
    session = null;
    return { deletedCount: 1 };
  });
  t.mock.method(SessionsCollection, 'create', async (data) => {
    session = { _id: sessionId, ...data };
    return session;
  });
  t.mock.method(ContactsCollection, 'findOne', async (query) =>
    matches(contact, query) ? { ...contact } : null,
  );
  t.mock.method(ContactsCollection, 'create', async (data) => {
    contact = { _id: CID, photo: null, ...data };
    return contact;
  });
  t.mock.method(
    ContactsCollection,
    'findOneAndUpdate',
    async (query, { $set }) => {
      if (!matches(contact, query)) return null;
      Object.assign(contact, $set);
      return contact;
    },
  );
  t.mock.method(ContactsCollection, 'countDocuments', (query) => ({
    exec: async () => Number(Boolean(matches(contact, query))),
  }));
  t.mock.method(ContactsCollection, 'find', (query) => {
    const q = {
      sort: () => q,
      skip: () => q,
      limit: () => q,
      exec: async () => (matches(contact, query) ? [contact] : []),
    };
    return q;
  });

  t.mock.method(nodemailer, 'createTransport', (options) => {
    assert.equal(options.port, 2525);
    assert.equal(options.secure, false);
    assert.equal(options.requireTLS, true);
    assert.equal(options.auth.user, envValues.SMTP_USER);
    return {
      sendMail: async (message) => {
        messages.push(message);
        return { accepted: [message.to] };
      },
    };
  });
  t.mock.method(cloudinary.uploader, 'upload', async (file, options) => {
    assert.equal(options.resource_type, 'image');
    assert.deepEqual(await fs.readFile(file), image);
    const publicId = 'contacts/test-' + uploaded.length;
    const url =
      'https://res.cloudinary.com/test/image/upload/' + publicId + '.png';
    uploaded.push(file);
    return { secure_url: url, public_id: publicId };
  });
  t.mock.method(cloudinary.uploader, 'destroy', async (publicId) => {
    destroyed.push(publicId);
    return { result: 'ok' };
  });
});

const request = (method, route, { body, form, auth = false, cookie } = {}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = 'Bearer ' + ACCESS;
  if (cookie) headers.Cookie = cookie;
  return fetch(baseUrl + route, {
    method,
    headers,
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
};

const expectStatus = async (response, status, message) => {
  const result = await response.json();
  assert.equal(response.status, status, JSON.stringify(result));
  assert.equal(result.status, status);
  if (message) {
    assert.equal(
      status === 500
        ? result.data
        : status >= 400
          ? result.data.message
          : result.message,
      message,
    );
  }
  return result.data;
};

const sendReset = (email = user.email) =>
  request('POST', '/auth/send-reset-email', { body: { email } });

const reset = (token, password = NEW_PASSWORD) =>
  request('POST', '/auth/reset-pwd', { body: { token, password } });

const tokenFromEmail = () => {
  const url = messages[0].text.match(/https:\/\/\S+/)[0];
  const link = new URL(url);
  assert.equal(link.origin, 'https://frontend.example.com');
  assert.equal(link.pathname, '/auth/reset-password');
  assert.match(messages[0].html, /Reset password/);
  assert.ok(messages[0].html.includes('&lt;test&gt;'));
  return link.searchParams.get('token');
};

const tempEmpty = async () =>
  assert.deepEqual(await fs.readdir(TEMP_UPLOAD_DIR), []);

const validFields = {
  name: 'Test Contact',
  phoneNumber: '5550000000',
  contactType: 'personal',
  isFavourite: 'false',
};
const makeForm = (
  fields = validFields,
  file = image,
  mime = 'image/png',
  key = 'photo',
) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  if (file) form.append(key, new Blob([file], { type: mime }), 'test.png');
  return form;
};

test('send-reset-email issues a signed five-minute token in the email only', async () => {
  assert.deepEqual(
    await expectStatus(
      await sendReset(' TRAINING@example.com '),
      200,
      'Reset password email has been successfully sent.',
    ),
    {},
  );
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, user.email);
  assert.equal(messages[0].from, envValues.SMTP_FROM);
  const payload = jwt.verify(tokenFromEmail(), envValues.JWT_SECRET);
  assert.equal(payload.email, user.email);
  assert.equal(payload.sub, ID);
  assert.equal(payload.exp - payload.iat, 300);
  assert.equal(payload.purpose, 'password-reset');
  assert.ok(!JSON.stringify(payload).includes(user.password));
});

test('send-reset-email rejects invalid and missing email, and unknown user', async () => {
  await expectStatus(await sendReset('not-an-email'), 400);
  await expectStatus(
    await request('POST', '/auth/send-reset-email', { body: {} }),
    400,
  );
  await expectStatus(
    await sendReset('unknown@example.com'),
    404,
    'User not found!',
  );
  assert.equal(messages.length, 0);
});

test('SMTP failure exposes only the required safe 500 message in production', async (t) => {
  t.mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async () => {
      throw new Error('Sensitive provider error');
    },
  }));
  await expectStatus(
    await sendReset(),
    500,
    'Failed to send the email, please try again later.',
  );
});

test('reset changes bcrypt hash, invalidates the old session and rejects replay', async () => {
  await expectStatus(await sendReset(), 200);
  const token = tokenFromEmail();
  assert.deepEqual(
    await expectStatus(
      await reset(token),
      200,
      'Password has been successfully reset.',
    ),
    {},
  );
  assert.equal(await bcrypt.compare(NEW_PASSWORD, user.password), true);
  assert.equal(await bcrypt.compare(OLD_PASSWORD, user.password), false);
  assert.equal(session, null);
  await expectStatus(await request('GET', '/contacts', { auth: true }), 401);
  await expectStatus(
    await request('POST', '/auth/refresh', {
      cookie: `sessionId=${sessionId}; refreshToken=${REFRESH}`,
    }),
    401,
  );
  await expectStatus(await reset(token), 401, 'Token is expired or invalid.');
  await expectStatus(
    await request('POST', '/auth/login', {
      body: { email: user.email, password: OLD_PASSWORD },
    }),
    401,
  );
  await expectStatus(
    await request('POST', '/auth/login', {
      body: { email: user.email, password: NEW_PASSWORD },
    }),
    200,
  );
});

test('reset rejects expired, tampered, different-purpose and invalid tokens', async () => {
  const good = createResetToken(user);
  const payload = jwt.decode(good);
  const expired = jwt.sign(
    { ...payload, iat: 1, exp: 301 },
    envValues.JWT_SECRET,
  );
  const wrongPurpose = jwt.sign(
    { ...payload, purpose: 'access' },
    envValues.JWT_SECRET,
  );
  const tampered =
    good.slice(0, good.lastIndexOf('.') + 1) + 'invalid-signature';
  for (const token of [expired, wrongPurpose, tampered, 'invalid']) {
    await expectStatus(await reset(token), 401, 'Token is expired or invalid.');
  }
  assert.equal(await bcrypt.compare(OLD_PASSWORD, user.password), true);
  assert.ok(session);
});

test('reset validates body and missing user for a valid issued token', async () => {
  const token = createResetToken(user);
  await expectStatus(await reset(token, ''), 400);
  await expectStatus(await reset(token, 'a'.repeat(73)), 400);
  await expectStatus(
    await request('POST', '/auth/reset-pwd', {
      body: { password: NEW_PASSWORD },
    }),
    400,
  );
  user = null;
  await expectStatus(await reset(token), 404, 'User not found!');
});

test('concurrent reset requests can update the password at most once', async () => {
  const token = createResetToken(user);
  const results = await Promise.all([reset(token), reset(token)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);
  await Promise.all(results.map((r) => r.text()));
});

test('Cloudinary POST photo saves the HTTPS URL and correctly parses false multipart boolean', async () => {
  const data = await expectStatus(
    await request('POST', '/contacts', {
      form: makeForm(),
      auth: true,
    }),
    201,
  );
  assert.match(data.photo, /^https:\/\/res\.cloudinary\.com/);
  assert.equal(data.photo, contact.photo);
  assert.equal(data.isFavourite, false);
  assert.equal(data.userId, ID);
  await tempEmpty();
  assert.equal(uploaded.length, 1);
  const single = await expectStatus(
    await request('GET', '/contacts/' + CID, { auth: true }),
    200,
  );
  assert.equal(single.photo, data.photo);
  const list = await expectStatus(
    await request('GET', '/contacts', { auth: true }),
    200,
  );
  assert.equal(list.data[0].photo, data.photo);
});

test('photo-only PATCH updates the URL and JSON PATCH preserves it', async () => {
  const previous = contact.photo;
  const updated = await expectStatus(
    await request('PATCH', '/contacts/' + CID, {
      form: makeForm({}),
      auth: true,
    }),
    200,
  );
  assert.notEqual(updated.photo, previous);
  const next = await expectStatus(
    await request('PATCH', '/contacts/' + CID, {
      body: { name: 'New Name' },
      auth: true,
    }),
    200,
  );
  assert.equal(next.photo, updated.photo);
  await tempEmpty();
});

test('multipart text-only POST works without external cloud credentials or upload', async () => {
  const data = await expectStatus(
    await request('POST', '/contacts', {
      form: makeForm(validFields, null),
      auth: true,
    }),
    201,
  );
  assert.equal(data.isFavourite, false);
  assert.equal(data.photo, null);
  assert.equal(uploaded.length, 0);
});

test('unauthenticated or other-owned upload does not reach Cloudinary', async () => {
  await expectStatus(
    await request('POST', '/contacts', { form: makeForm() }),
    401,
  );
  contact.userId = OTHER;
  await expectStatus(
    await request('PATCH', '/contacts/' + CID, {
      form: makeForm({}),
      auth: true,
    }),
    404,
    'Contact not found',
  );
  assert.equal(uploaded.length, 0);
  await tempEmpty();
});

test('multipart validation and spoofed photo/userId fields are rejected and cleaned up', async () => {
  for (const fields of [
    { ...validFields, isFavourite: 'no' },
    { ...validFields, name: 'a' },
    { ...validFields, userId: OTHER },
    { ...validFields, photo: 'https://example.com/fake.png' },
  ]) {
    await expectStatus(
      await request('POST', '/contacts', {
        form: makeForm(fields),
        auth: true,
      }),
      400,
    );
    await tempEmpty();
  }
  assert.equal(uploaded.length, 0);
});

test('file size, file field, MIME and spoofed signatures are rejected', async () => {
  const scenarios = [
    [makeForm(validFields, image, 'image/png', 'file'), 400],
    [makeForm(validFields, image, 'application/pdf'), 400],
    [makeForm(validFields, Buffer.from('Not an image'), 'image/png'), 400],
    [makeForm(validFields, Buffer.alloc(MAX_PHOTO_SIZE + 1), 'image/png'), 413],
  ];
  for (const [form, status] of scenarios) {
    await expectStatus(
      await request('POST', '/contacts', { form, auth: true }),
      status,
    );
    await tempEmpty();
  }
  assert.equal(uploaded.length, 0);
});

test('Cloudinary failure leaves existing photo intact and cleans temp', async (t) => {
  const previous = contact.photo;
  t.mock.method(cloudinary.uploader, 'upload', async () => {
    throw new Error('Sensitive cloud failure');
  });
  await expectStatus(
    await request('PATCH', '/contacts/' + CID, {
      form: makeForm({}),
      auth: true,
    }),
    500,
    'Internal server error',
  );
  assert.equal(contact.photo, previous);
  await tempEmpty();
});

test('DB failure removes newly uploaded unassociated asset and temp file', async (t) => {
  t.mock.method(ContactsCollection, 'create', async () => {
    throw new Error('DB failure');
  });
  await expectStatus(
    await request('POST', '/contacts', {
      form: makeForm(),
      auth: true,
    }),
    500,
    'Internal server error',
  );
  assert.deepEqual(destroyed, ['contacts/test-0']);
  await tempEmpty();
});

test('Contact schema has optional String photo', () => {
  assert.equal(ContactsCollection.schema.path('photo').instance, 'String');
  assert.notEqual(ContactsCollection.schema.path('photo').isRequired, true);
  assert.equal(new ContactsCollection().photo, null);
});
