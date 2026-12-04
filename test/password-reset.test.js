const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createPasswordResetHandler, verifyPassword } = require('../src/password-reset');

const origin = 'https://civilslens.example';
const password = 'a strong new password';

async function fixture(t, options = {}) {
  const emails = [];
  const updates = [];
  let time = Date.now();
  const handler = createPasswordResetHandler({
    baseUrl: origin,
    users: {
      async findByEmail(email) {
        return email === 'user@example.com' ? { id: 'user-1', email } : undefined;
      },
      async updatePassword(id, hash) {
        updates.push({ id, hash });
      },
      ...options.users
    },
    async sendEmail(email) {
      emails.push(email);
      if (options.mailFails) throw new Error('Private provider details');
    },
    now: () => time
  });
  const server = http.createServer(async (request, response) => {
    if (!await handler(request, response)) {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = `http://127.0.0.1:${server.address().port}`;
  async function get(path) {
    const response = await fetch(address + path);
    return { status: response.status, headers: response.headers, body: await response.text() };
  }
  async function getRaw(path) {
    return new Promise((resolve, reject) => {
      http.get({ hostname: '127.0.0.1', port: server.address().port, path }, (response) => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      }).on('error', reject);
    });
  }
  async function post(path, values, headers = {}) {
    const response = await fetch(address + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/x-www-form-urlencoded', ...headers },
      body: new URLSearchParams(values)
    });
    return { status: response.status, body: await response.text() };
  }
  async function issue() {
    await post('/forgot-password', { email: 'user@example.com' });
    return new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]).searchParams.get('token');
  }
  return {
    emails, updates, get, getRaw, post, issue,
    advance(milliseconds) { time += milliseconds; }
  };
}

test('login and forgot-password pages expose accessible reset forms', async (t) => {
  const app = await fixture(t);
  const login = await app.get('/login');
  assert.equal(login.status, 200);
  assert.match(login.body, /href="\/forgot-password">Forgot Password/);
  const forgot = await app.get('/forgot-password');
  assert.match(forgot.body, /method="post" action="\/forgot-password"/);
  assert.match(forgot.body, /type="email"/);
  assert.equal((await app.post('/login', {})).status, 404);
  assert.equal((await app.get('/unrelated')).status, 404);
});

test('emails a trusted, random link to the registered address without disclosing accounts', async (t) => {
  const app = await fixture(t);
  const known = await app.post('/forgot-password', { email: ' USER@example.com ' }, { host: 'attacker.example' });
  const unknown = await app.post('/forgot-password', { email: 'missing@example.com' });
  const invalid = await app.post('/forgot-password', { email: 'not-an-email' });
  assert.deepEqual(known, unknown);
  assert.deepEqual(known, invalid);
  assert.equal(app.emails.length, 1);
  assert.equal(app.emails[0].to, 'user@example.com');
  assert.match(app.emails[0].text, /https:\/\/civilslens\.example\/reset-password\?token=[a-f0-9]{64}/);
  assert.match(app.emails[0].text, /15 minutes/);
  assert.doesNotMatch(known.body, /token=/);
  const token = new URL(app.emails[0].text.match(/https:\/\/\S+/)[0]).searchParams.get('token');
  const form = await app.get(`/reset-password?token=${token}`);
  assert.equal(form.status, 200);
  assert.match(form.body, /name="confirmation"/);
  assert.match(form.body, /autocomplete="new-password"/);
  assert.equal(form.headers.get('cache-control'), 'no-store');
  assert.equal(form.headers.get('referrer-policy'), 'no-referrer');
  assert.match(form.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('validates passwords, hashes the accepted password, and confirms a single-use reset', async (t) => {
  const app = await fixture(t);
  const token = await app.issue();
  for (const [value, confirmation] of [
    ['short', 'short'],
    ['x'.repeat(129), 'x'.repeat(129)],
    [password, 'different password'],
    ['', '']
  ]) {
    const result = await app.post('/reset-password', { token, password: value, confirmation });
    assert.equal(result.status, 400);
    assert.match(result.body, /Passwords must match/);
    assert.doesNotMatch(result.body, /value="a strong new password"/);
  }
  assert.equal(app.updates.length, 0);
  const result = await app.post('/reset-password', { token, password, confirmation: password });
  assert.equal(result.status, 200);
  assert.match(result.body, /Password reset successful/);
  assert.match(result.body, /href="\/login"/);
  assert.equal(app.updates.length, 1);
  assert.equal(app.updates[0].id, 'user-1');
  assert.notEqual(app.updates[0].hash, password);
  assert.equal(await verifyPassword(password, app.updates[0].hash), true);
  assert.equal(await verifyPassword('wrong password', app.updates[0].hash), false);
  assert.equal((await app.get(`/reset-password?token=${token}`)).status, 400);
  assert.equal((await app.post('/reset-password', { token, password, confirmation: password })).status, 400);
  assert.equal(app.updates.length, 1);
});

test('rejects malformed, unknown and expired tokens before updating a password', async (t) => {
  const app = await fixture(t);
  for (const token of ['', '<script>alert(1)</script>', '0'.repeat(64)]) {
    const form = await app.get(`/reset-password?token=${encodeURIComponent(token)}`);
    assert.equal(form.status, 400);
    assert.doesNotMatch(form.body, /<script>/i);
    assert.equal((await app.post('/reset-password', { token, password, confirmation: password })).status, 400);
  }
  const token = await app.issue();
  app.advance(15 * 60 * 1000);
  assert.equal((await app.get(`/reset-password?token=${token}`)).status, 400);
  assert.equal((await app.post('/reset-password', { token, password, confirmation: password })).status, 400);
  assert.equal(app.updates.length, 0);
});

test('throttles repeated requests and invalidates earlier links on reissue', async (t) => {
  const app = await fixture(t);
  const first = await app.issue();
  await app.post('/forgot-password', { email: 'USER@example.com' });
  assert.equal(app.emails.length, 1);
  app.advance(60 * 1000);
  const second = await app.issue();
  assert.notEqual(first, second);
  assert.equal((await app.get(`/reset-password?token=${first}`)).status, 400);
  assert.equal((await app.get(`/reset-password?token=${second}`)).status, 200);
});

test('concurrent submissions cannot reuse a token', async (t) => {
  const app = await fixture(t);
  const token = await app.issue();
  const results = await Promise.all([1, 2].map(() =>
    app.post('/reset-password', { token, password, confirmation: password })));
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  assert.equal(app.updates.length, 1);
});

test('email failures do not expose provider details or leave usable tokens', async (t) => {
  const app = await fixture(t, { mailFails: true });
  const result = await app.post('/forgot-password', { email: 'user@example.com' });
  assert.equal(result.status, 200);
  assert.doesNotMatch(result.body, /Private provider details/);
  const token = new URL(app.emails[0].text.match(/https:\/\/\S+/)[0]).searchParams.get('token');
  assert.equal((await app.get(`/reset-password?token=${token}`)).status, 400);
});

test('failed password persistence never reports success and consumes the token', async (t) => {
  const app = await fixture(t, {
    users: { async updatePassword() { throw new Error('Private database details'); } }
  });
  const token = await app.issue();
  const result = await app.post('/reset-password', { token, password, confirmation: password });
  assert.equal(result.status, 503);
  assert.doesNotMatch(result.body, /Private database details|Password reset successful/);
  assert.equal((await app.get(`/reset-password?token=${token}`)).status, 400);
});

test('rejects cross-origin submissions, unsupported media and oversized bodies', async (t) => {
  const app = await fixture(t);
  for (const suppliedOrigin of ['https://attacker.example', 'null', '']) {
    assert.equal((await app.post('/forgot-password', { email: 'user@example.com' },
      { origin: suppliedOrigin })).status, 403);
  }
  assert.equal((await app.post('/forgot-password', {}, { 'content-type': 'application/json' })).status, 415);
  assert.equal((await app.post('/forgot-password', { email: 'x'.repeat(8193) })).status, 413);
  assert.equal(app.emails.length, 0);
});

test('bounds requests per socket IP independently of email addresses', async (t) => {
  const app = await fixture(t);
  for (let index = 0; index < 10; index++) {
    assert.equal((await app.post('/forgot-password', { email: `unknown${index}@example.com` })).status, 200);
  }
  assert.equal((await app.post('/forgot-password', { email: 'user@example.com' })).status, 429);
  assert.equal(app.emails.length, 0);
  app.advance(60 * 1000);
  assert.equal((await app.post('/forgot-password', { email: 'user@example.com' })).status, 200);
  assert.equal(app.emails.length, 1);
});

test('malformed or foreign request URLs are rejected without crashing the handler', async (t) => {
  const app = await fixture(t);
  assert.equal(await app.getRaw('//['), 400);
  assert.equal(await app.getRaw('https://attacker.example/login'), 400);
  assert.equal((await app.get('/login')).status, 200);
});

test('rejects unsafe configuration and malformed stored password hashes', async () => {
  for (const baseUrl of [
    'http://civilslens.example', 'https://user@civilslens.example',
    'https://civilslens.example/path', 'https://civilslens.example/?query=1',
    'https://civilslens.example/#fragment'
  ]) {
    assert.throws(() => createPasswordResetHandler({ baseUrl }), /trusted HTTPS origin/);
  }
  assert.throws(() => createPasswordResetHandler({ baseUrl: origin }), /user store/);
  assert.equal(await verifyPassword(password, 'plaintext'), false);
  assert.equal(await verifyPassword(null, null), false);
});
