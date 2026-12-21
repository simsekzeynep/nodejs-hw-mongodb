import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { setupServer } from '../src/server.js';
import { SWAGGER_PATH } from '../src/constants/index.js';

const spec = JSON.parse(readFileSync(SWAGGER_PATH, 'utf8'));
const getContact = spec.paths['/contacts/{contactId}'].get;
const postContact = spec.paths['/contacts'].post;
const patchContact = spec.paths['/contacts/{contactId}'].patch;

const resolve = (schema) =>
  schema.$ref
    ? schema.$ref
        .slice(2)
        .split('/')
        .reduce((value, key) => value[key], spec)
    : schema;

test('bundle includes all contact and optional auth routes with distinct IDs', () => {
  assert.equal(spec.openapi, '3.1.0');
  const operations = Object.values(spec.paths).flatMap(Object.values);
  assert.equal(operations.length, 11);
  assert.equal(new Set(operations.map((op) => op.operationId)).size, 11);
  assert.deepEqual(Object.keys(spec.paths['/contacts']).sort(), [
    'get',
    'post',
  ]);
  assert.deepEqual(Object.keys(spec.paths['/contacts/{contactId}']).sort(), [
    'delete',
    'get',
    'patch',
  ]);
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const operation of Object.values(methods)) {
      assert.ok(operation.tags.length);
      assert.ok(operation.summary);
      assert.ok(operation.description);
      if (path.startsWith('/contacts')) {
        assert.deepEqual(operation.security, [{ bearerAuth: [] }]);
        assert.ok(operation.responses['401']);
      }
    }
  }
  assert.deepEqual(getContact.parameters[0].in, 'path');
  assert.equal(getContact.parameters[0].name, 'contactId');
  assert.ok(getContact.responses['404']);
  assert.equal(spec.components.securitySchemes.bearerAuth.scheme, 'bearer');
  assert.ok(
    spec.servers.some((server) => server.url === 'http://localhost:3000'),
  );
});

test('list documents actual query fields and nested pagination data', () => {
  const op = spec.paths['/contacts'].get;
  assert.deepEqual(
    op.parameters.map(({ name, in: location }) => {
      assert.equal(location, 'query');
      return name;
    }),
    ['page', 'perPage', 'sortBy', 'sortOrder', 'type', 'isFavourite'],
  );
  const response = op.responses['200'].content['application/json'].schema;
  const pagination = resolve(response.properties.data);
  assert.equal(pagination.properties.data.type, 'array');
  assert.equal(pagination.properties.totalPages.minimum, 1);
  assert.equal(pagination.properties.hasNextPage.type, 'boolean');
});

test('create and patch document both JSON and binary multipart without client-owned fields', () => {
  for (const operation of [postContact, patchContact]) {
    const media = operation.requestBody.content;
    const jsonBody = resolve(media['application/json'].schema);
    const formBody = resolve(media['multipart/form-data'].schema);
    assert.equal(jsonBody.properties.photo, undefined);
    assert.equal(formBody.properties.photo.format, 'binary');
    assert.equal(formBody.properties.userId, undefined);
    assert.equal(jsonBody.additionalProperties, false);
    assert.ok(operation.responses['413']);
  }
  assert.deepEqual(
    resolve(postContact.requestBody.content['application/json'].schema)
      .required,
    ['name', 'phoneNumber', 'contactType'],
  );
  assert.equal(
    resolve(patchContact.requestBody.content['multipart/form-data'].schema)
      .required,
    undefined,
  );
  const created =
    postContact.responses['201'].content['application/json'].schema;
  const contact = resolve(created.properties.data);
  assert.deepEqual(contact.properties.photo.type, ['string', 'null']);
});

test('204 operations have no content and auth cookie access is documented', () => {
  assert.equal(
    spec.paths['/contacts/{contactId}'].delete.responses['204'].content,
    undefined,
  );
  assert.equal(
    spec.paths['/auth/logout'].post.responses['204'].content,
    undefined,
  );
  assert.deepEqual(spec.paths['/auth/refresh'].post.security, [
    { refreshTokenCookie: [], sessionIdCookie: [] },
  ]);
});

test('all bundle refs resolve inside the generated JSON', () => {
  const visit = (value) => {
    if (!value || typeof value !== 'object') return;
    if (value.$ref) {
      assert.match(value.$ref, /^#\//);
      assert.ok(resolve(value), value.$ref);
    }
    Object.values(value).forEach(visit);
  };
  visit(spec);
});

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

test('Swagger UI is served without auth and contains the generated API contract', async () => {
  const page = await fetch(baseUrl + '/api-docs');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Swagger UI/);
  const init = await fetch(baseUrl + '/api-docs/swagger-ui-init.js');
  assert.equal(init.status, 200);
  const script = await init.text();
  assert.match(script, /getContactById/);
  assert.match(script, /sendResetEmail/);
  assert.match(script, /bearerAuth/);
  assert.equal(
    (await fetch(baseUrl + '/api-docs/swagger-ui-bundle.js')).status,
    200,
  );
});

test('public documentation does not bypass contacts authentication', async () => {
  const res = await fetch(baseUrl + '/contacts');
  assert.equal(res.status, 401);
  assert.equal(
    (await res.json()).data.message,
    'Please provide Authorization header',
  );
});
