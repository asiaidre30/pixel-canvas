const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');

const root = path.join(__dirname, '..');
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-canvas-test-'));
const databasePath = path.join(temporaryDirectory, 'test.sqlite');
let server;
let baseUrl;
let username;

const findAvailablePort = async () => {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
};

const waitForServer = async () => {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Test server exited with code ${server.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/api/theme`);
      if (response.ok) return;
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error('Test server did not start in time');
};

before(async () => {
  const port = await findAvailablePort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      SESSION_SECRET: 'test-session-secret',
      DATABASE_PATH: databasePath,
      ADMIN_USERNAME: '',
      ADMIN_PASSWORD: '',
    },
    stdio: 'ignore',
  });
  await waitForServer();
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill('SIGTERM');
    await new Promise((resolve) => server.once('exit', resolve));
  }

  if (fs.existsSync(databasePath)) {
    const Database = require('better-sqlite3');
    const db = new Database(databasePath);
    const user = username && db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (user) {
      db.prepare('DELETE FROM likes WHERE user_id = ? OR art_id IN (SELECT id FROM art WHERE user_id = ?)').run(user.id, user.id);
      db.prepare('DELETE FROM art WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    }
    db.close();
  }
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

test('signup, login, gallery save, likes, and reports work with validated data', async () => {
  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const suffix = Math.random().toString(36).slice(2, 14);
  username = `t_${suffix}`;
  const password = 'canvas-test-password';
  const signupOptions = (body) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const shortPassword = await fetch(`${baseUrl}/api/auth/signup`, signupOptions({
    username,
    password: 'short7',
  }));
  assert.equal(shortPassword.status, 400);

  const signup = await fetch(`${baseUrl}/api/auth/signup`, signupOptions({ username, password }));
  assert.equal(signup.status, 201);
  const cookie = signup.headers.get('set-cookie').split(';')[0];

  const session = await fetch(`${baseUrl}/api/session`, { headers: { Cookie: cookie } });
  assert.equal((await session.json()).user.username, username);

  const invalidSave = await fetch(`${baseUrl}/api/gallery/save`, {
    ...signupOptions({ title: 'Bad board', pixels_json: '[]' }),
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
  });
  assert.equal(invalidSave.status, 400);

  const pixels = Array.from({ length: 32 }, () => Array(32).fill('#ffffff'));
  pixels[0][0] = '#48dbfb';
  const save = await fetch(`${baseUrl}/api/gallery/save`, {
    ...signupOptions({ title: 'First piece', pixels_json: JSON.stringify(pixels), theme: 'Test theme' }),
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
  });
  assert.equal(save.status, 201);
  const { artId } = await save.json();

  const like = await fetch(`${baseUrl}/api/gallery/like/${artId}`, {
    method: 'POST',
    headers: { Cookie: cookie },
  });
  assert.equal(like.status, 201);
  assert.equal((await like.json()).count, 1);

  const report = await fetch(`${baseUrl}/api/gallery/report/${artId}`, {
    method: 'POST',
  });
  assert.equal(report.status, 200);

  const gallery = await fetch(`${baseUrl}/api/gallery/all`);
  const { art } = await gallery.json();
  const savedPiece = art.find((piece) => piece.id === artId);
  assert.equal(savedPiece.title, 'First piece');
  assert.equal(savedPiece.reported, 1);

  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie },
  });
  assert.equal(logout.status, 200);

  const login = await fetch(`${baseUrl}/api/auth/login`, signupOptions({ username, password }));
  assert.equal(login.status, 200);
  assert.ok(login.headers.get('set-cookie'));
});
