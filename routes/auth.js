const express = require('express');
const bcrypt = require('bcrypt');
const { db } = require('../db');

const router = express.Router();
const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{3,20}$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

const sendServerError = (res) => {
  res.status(500).json({ error: 'Unable to complete that request right now.' });
};

const establishSession = (req, res, user, status = 200) => {
  req.session.regenerate((error) => {
    if (error) {
      console.error('Unable to regenerate session:', error);
      return sendServerError(res);
    }

    req.session.user = user;
    req.session.save((saveError) => {
      if (saveError) {
        console.error('Unable to save session:', saveError);
        return sendServerError(res);
      }

      res.status(status).json({ user });
    });
  });
};

router.post('/signup', (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!USERNAME_PATTERN.test(username)) {
    return res.status(400).json({ error: 'Username must be 3–20 letters, numbers, underscores, or dashes.' });
  }

  const passwordBytes = Buffer.byteLength(password, 'utf8');
  if (password.length < MIN_PASSWORD_LENGTH || passwordBytes > MAX_PASSWORD_BYTES) {
    return res.status(400).json({ error: 'Password must be at least 8 characters and no more than 72 bytes.' });
  }

  const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existingUser) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }

  try {
    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(username, passwordHash);
    return establishSession(req, res, { id: Number(result.lastInsertRowid), username }, 201);
  } catch (error) {
    console.error('Unable to create account:', error);
    return sendServerError(res);
  }
});

router.post('/login', (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!USERNAME_PATTERN.test(username) || !password || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return res.status(400).json({ error: 'Enter a valid username and password.' });
  }

  const user = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  return establishSession(req, res, { id: user.id, username: user.username });
});

router.post('/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error('Unable to destroy session:', error);
      return sendServerError(res);
    }

    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

module.exports = router;
