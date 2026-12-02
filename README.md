# CivilsLens

## Exam countdown

Use `daysUntil(examDate, today)` to calculate how many whole days remain until an exam date.

```js
const { daysUntil } = require('./src/countdown');

console.log(daysUntil('2027-05-25'));
console.log(daysUntil(new Date('2027-05-25'), new Date('2027-05-20')));
```

## Email password reset

The repository does not yet include an authentication server, user database, or
email provider. `createPasswordResetHandler` supplies dependency-free Node HTTP
pages and reset logic for integration with those services:

```js
const http = require('node:http');
const { createPasswordResetHandler, verifyPassword } = require('./src/password-reset');

const reset = createPasswordResetHandler({
  baseUrl: 'https://civilslens.example',
  users: userStore,
  sendEmail: enqueueEmail
});

http.createServer(async (request, response) => {
  if (await reset(request, response)) return;
  // The host application handles POST /login and other routes.
  response.writeHead(404);
  response.end();
}).listen(3000);
```

Provide these application-owned adapters (the names in the example are placeholders,
not bundled database or email implementations):

- `userStore.findByEmail(normalizedEmail)` returns `{ id, email }` for a registered
  account, or `undefined`. Use a stable, unique ID and the account's stored,
  verified email address, not an address supplied by the requester.
- `userStore.updatePassword(id, passwordHash)` must atomically persist the hash
  **and revoke existing login/remember-me sessions**, or reject without changes.
  Hashes use salted Node `scrypt` (N=16384, r=8, p=5, encoded with the hash);
  the exported async `verifyPassword(password, passwordHash)` checks this format
  during sign-in.
  Do not store plaintext passwords.
- `enqueueEmail({ to, subject, text })` must durably enqueue delivery through your
  transactional email provider. It should return promptly so provider latency
  does not reveal registered accounts. A failed enqueue invalidates the link;
  users always see the same reset-request acknowledgement.

Mount one handler instance per server, behind HTTPS at the configured public
origin. The handler serves `GET /login` (including **Forgot Password?**),
`GET/POST /forgot-password`, and `GET/POST /reset-password`. It returns `false`
for unrelated routes and delegates `POST /login` to the host application.
POSTs require a matching `Origin` header and URL-encoded forms.

Links contain 256-bit random tokens, expire after 15 minutes, and work once.
Only token hashes are retained. Reissuing a link invalidates the earlier link;
opening a link does not consume it. Passwords must match their confirmation and
contain 12–128 characters. Successful resets show a confirmation and a sign-in
link, without automatically signing users in.

Reset state, a bounded per-email one-minute request cooldown, and a ten-POSTs-per-minute
socket-IP limit are **in memory**. Password resets allow at most four concurrent
hash operations. Restarting the server invalidates outstanding links. This implementation is for
a single server process; multi-process or distributed deployment requires a shared
token store with atomic single-use consumption and shared rate limits first.
Behind a proxy, the socket-IP limit is shared by clients of that proxy; forwarded
headers are deliberately not trusted. Apply per-client/global rate limits at the
gateway as well, and bound concurrent password verification in your login handler.
Use a dummy hash verification for unknown login accounts to avoid timing leaks.
Disable or redact query-string logging for `/reset-password` in the server, proxy, and monitoring
tools; reset links must not appear in logs. Keep provider credentials outside
source control. Responses prohibit caching, referrer leakage, framing, and
third-party scripts.

Run the existing tests with `npm test`, or target this feature with
`node --test test/password-reset.test.js`.
