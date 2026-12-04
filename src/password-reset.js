const { createHash, randomBytes, scrypt: scryptCallback, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(scryptCallback);
const scryptOptions = { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 };
const lifetime = 15 * 60 * 1000;
const requestMessage = 'If an account exists for that email, a password reset link will be sent.';
const invalidMessage = 'This reset link is invalid or expired. Please request a new link.';
const tokenPattern = /^[a-f0-9]{64}$/;

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64, scryptOptions);
  return `scrypt$16384$8$5$${salt}$${key.toString('hex')}`;
}

async function verifyPassword(password, encoded) {
  if (typeof password !== 'string' || password.length > 128 ||
      typeof encoded !== 'string' || !/^scrypt\$16384\$8\$5\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(encoded)) {
    return false;
  }
  const [, , , , salt, key] = encoded.split('$');
  const actual = await scrypt(password, salt, 64, scryptOptions);
  return timingSafeEqual(actual, Buffer.from(key, 'hex'));
}

function createPasswordResetHandler({ baseUrl, users, sendEmail, now = Date.now }) {
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' || base.username || base.password ||
      base.pathname !== '/' || base.search || base.hash) {
    throw new TypeError('baseUrl must be a trusted HTTPS origin');
  }
  if (typeof users?.findByEmail !== 'function' ||
      typeof users?.updatePassword !== 'function' || typeof sendEmail !== 'function') {
    throw new TypeError('A user store and email delivery function are required');
  }

  const tokens = new Map();
  const requests = new Map();
  const clients = new Map();
  const pending = new Set();

  function prune() {
    for (const [key, record] of tokens) {
      if (record.expiresAt <= now()) tokens.delete(key);
    }
    for (const [key, expiresAt] of requests) {
      if (expiresAt <= now()) requests.delete(key);
    }
    for (const [key, record] of clients) {
      if (record.expiresAt <= now()) clients.delete(key);
    }
  }

  function validToken(token) {
    if (typeof token !== 'string' || !tokenPattern.test(token)) return undefined;
    const record = tokens.get(digest(token));
    return record && record.expiresAt > now() ? record : undefined;
  }

  async function requestReset(email) {
    prune();
    if (typeof email !== 'string') return;
    email = email.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    const emailKey = digest(email);
    if (requests.has(emailKey) || requests.size >= 1000 || tokens.size >= 1000) return;
    requests.set(emailKey, now() + 60 * 1000);
    let tokenHash;
    try {
      const user = await users.findByEmail(email);
      if (!user || pending.has(user.id)) return;
      const token = randomBytes(32).toString('hex');
      tokenHash = digest(token);
      for (const [key, record] of tokens) {
        if (record.userId === user.id) tokens.delete(key);
      }
      tokens.set(tokenHash, { userId: user.id, expiresAt: now() + lifetime });
      const link = new URL('/reset-password', base);
      link.searchParams.set('token', token);
      await sendEmail({
        to: user.email,
        subject: 'Reset your CivilsLens password',
        text: `Reset your password using this link (valid for 15 minutes, once only):\n${link.href}\n\nIf you did not request this, ignore this email.`
      });
    } catch {
      if (tokenHash) tokens.delete(tokenHash);
    }
  }

  function page(response, status, title, content) {
    response.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title></head><body><main><h1>${title}</h1>${content}</main></body></html>`);
  }

  function resetForm(token, message = '') {
    return `${message ? `<p role="alert">${message}</p>` : ''}
      <form method="post" action="/reset-password">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <label>New password <input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
        <label>Confirm password <input type="password" name="confirmation" autocomplete="new-password" minlength="12" maxlength="128" required></label>
        <p>Use 12–128 characters.</p><button type="submit">Reset password</button>
      </form>`;
  }

  return async function handlePasswordReset(request, response) {
    let url;
    try {
      url = new URL(request.url, base);
      if (url.origin !== base.origin) throw new TypeError('Unexpected origin');
    } catch {
      page(response, 400, 'Request rejected', '<p>Invalid request URL.</p>');
      return true;
    }
    const route = url.pathname;
    if (!['/login', '/forgot-password', '/reset-password'].includes(route) ||
        (route === '/login' && request.method !== 'GET')) return false;

    const invalid = () => page(response, 400, 'Reset password',
      `<p role="alert">${invalidMessage}</p><a href="/forgot-password">Request a new link</a>`);
    if (request.method === 'GET') {
      if (route === '/login') {
        page(response, 200, 'Sign in', `<form method="post" action="/login">
          <label>Email <input type="email" name="email" autocomplete="username" required></label>
          <label>Password <input type="password" name="password" autocomplete="current-password" required></label>
          <button type="submit">Sign in</button></form><a href="/forgot-password">Forgot Password?</a>`);
      } else if (route === '/forgot-password') {
        page(response, 200, 'Forgot password', `<form method="post" action="/forgot-password">
          <label>Email <input type="email" name="email" autocomplete="email" maxlength="254" required></label>
          <button type="submit">Send reset link</button></form><a href="/login">Back to sign in</a>`);
      } else {
        const token = url.searchParams.get('token');
        if (!validToken(token)) invalid();
        else page(response, 200, 'Reset password', resetForm(token));
      }
      return true;
    }
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST');
      page(response, 405, 'Method not allowed', '<p>Use GET or POST.</p>');
      return true;
    }
    if (request.headers.origin !== base.origin) {
      page(response, 403, 'Request rejected', '<p>Please submit the form from this site.</p>');
      return true;
    }
    prune();
    const clientKey = request.socket.remoteAddress;
    let client = clients.get(clientKey);
    if ((!client && clients.size >= 1000) || (client && client.count >= 10)) {
      response.setHeader('Retry-After', '60');
      page(response, 429, 'Too many requests', '<p>Please wait a minute and try again.</p>');
      return true;
    }
    if (!client) {
      client = { count: 0, expiresAt: now() + 60 * 1000 };
      clients.set(clientKey, client);
    }
    client.count++;
    if (request.headers['content-type']?.split(';')[0].trim() !== 'application/x-www-form-urlencoded') {
      page(response, 415, 'Request rejected', '<p>Submit a URL-encoded form.</p>');
      return true;
    }
    const chunks = [];
    try {
      let size = 0;
      for await (const chunk of request) {
        size += Buffer.byteLength(chunk);
        if (size > 8192) {
          page(response, 413, 'Request rejected', '<p>The form is too large.</p>');
          return true;
        }
        chunks.push(Buffer.from(chunk));
      }
    } catch {
      page(response, 400, 'Request rejected', '<p>Unable to read the form.</p>');
      return true;
    }
    const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    if (route === '/forgot-password') {
      await requestReset(form.get('email'));
      page(response, 200, 'Check your email', `<p role="status">${requestMessage}</p><a href="/login">Back to sign in</a>`);
      return true;
    }
    const token = form.get('token');
    const record = validToken(token);
    if (!record || pending.has(record.userId)) {
      invalid();
      return true;
    }
    const password = form.get('password');
    if (!password || password.length < 12 || password.length > 128 ||
        password !== form.get('confirmation')) {
      page(response, 400, 'Reset password', resetForm(token, 'Passwords must match and contain 12–128 characters.'));
      return true;
    }
    if (pending.size >= 4) {
      response.setHeader('Retry-After', '1');
      page(response, 429, 'Reset busy', '<p>Please try again shortly.</p>');
      return true;
    }
    pending.add(record.userId);
    try {
      const passwordHash = await hashPassword(password);
      if (validToken(token) !== record) {
        invalid();
        return true;
      }
      tokens.delete(digest(token));
      await users.updatePassword(record.userId, passwordHash);
      page(response, 200, 'Password reset successful',
        '<p role="status">Your password has been updated. Sign in with your new password.</p><a href="/login">Back to sign in</a>');
    } catch {
      page(response, 503, 'Reset unavailable',
        '<p>Unable to reset your password. Please request a new link and try again.</p><a href="/forgot-password">Request a new link</a>');
    } finally {
      pending.delete(record.userId);
    }
    return true;
  };
}

module.exports = { createPasswordResetHandler, verifyPassword };
