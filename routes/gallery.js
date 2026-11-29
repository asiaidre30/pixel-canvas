const express = require('express');
const { db } = require('../db');
const { getDailyTheme } = require('../theme');

const router = express.Router();

const isAuthenticated = (req, res, next) => {
  if (!req.session?.user) {
    return res.status(401).json({ error: 'Login required to save art.' });
  }

  next();
};

const isAdmin = (req, res, next) => {
  const adminUsername = (process.env.ADMIN_USERNAME || '').trim();
  if (!adminUsername || !req.session?.user || req.session.user.username !== adminUsername) {
    return res.status(403).json({ error: 'Admin access only.' });
  }

  next();
};

router.get('/all', (req, res) => {
  const rows = db.prepare(`
    SELECT a.id, a.title, a.pixels_json, a.theme, a.created_at, a.reported,
           u.username AS owner,
           COUNT(DISTINCT l.user_id) AS like_count
    FROM art a
    LEFT JOIN users u ON u.id = a.user_id
    LEFT JOIN likes l ON l.art_id = a.id
    GROUP BY a.id
    ORDER BY a.created_at DESC
  `).all();

  res.json({ art: rows });
});

router.post('/save', isAuthenticated, (req, res) => {
  const title = typeof req.body?.title === 'string'
    ? req.body.title.trim().replace(/[\u0000-\u001F\u007F]/g, '')
    : '';
  const pixelsJson = typeof req.body?.pixels_json === 'string' ? req.body.pixels_json : '';
  const theme = typeof req.body?.theme === 'string'
    ? req.body.theme.trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 100)
    : getDailyTheme();

  if (!title || title.length > 80) {
    return res.status(400).json({ error: 'Title must be between 1 and 80 characters.' });
  }

  if (!pixelsJson) {
    return res.status(400).json({ error: 'Pixel data is missing.' });
  }

  let pixels;
  try {
    pixels = JSON.parse(pixelsJson);
  } catch (error) {
    return res.status(400).json({ error: 'Pixel data is invalid.' });
  }

  if (
    !Array.isArray(pixels) ||
    pixels.length !== 32 ||
    pixels.some((row) =>
      !Array.isArray(row) ||
      row.length !== 32 ||
      row.some((color) => typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))
    )
  ) {
    return res.status(400).json({ error: 'Pixel data must contain a valid 32x32 board.' });
  }

  const artId = db.prepare(`
    INSERT INTO art (user_id, title, pixels_json, theme, reported)
    VALUES (?, ?, ?, ?, 0)
  `).run(req.session.user.id, title, pixelsJson, theme).lastInsertRowid;

  res.status(201).json({ success: true, artId });
});

router.post('/report/:id', (req, res) => {
  const artId = Number(req.params.id);
  if (!Number.isInteger(artId)) {
    return res.status(400).json({ error: 'Invalid art id.' });
  }

  const result = db.prepare('UPDATE art SET reported = 1 WHERE id = ?').run(artId);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Art not found.' });
  }

  res.json({ success: true });
});

router.post('/delete/:id', isAdmin, (req, res) => {
  const artId = Number(req.params.id);
  if (!Number.isInteger(artId)) {
    return res.status(400).json({ error: 'Invalid art id.' });
  }

  db.prepare('DELETE FROM likes WHERE art_id = ?').run(artId);
  const result = db.prepare('DELETE FROM art WHERE id = ?').run(artId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Art not found.' });
  }

  res.json({ success: true });
});

router.post('/like/:id', (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({ error: 'Login required to like art.' });
  }

  const artId = Number(req.params.id);
  if (!Number.isInteger(artId)) {
    return res.status(400).json({ error: 'Invalid art id.' });
  }

  const row = db.prepare('SELECT id FROM art WHERE id = ?').get(artId);
  if (!row) {
    return res.status(404).json({ error: 'Art not found.' });
  }

  const existing = db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND art_id = ?').get(req.session.user.id, artId);
  if (existing) {
    return res.status(409).json({ error: 'You already liked this piece.' });
  }

  db.prepare('INSERT INTO likes (user_id, art_id) VALUES (?, ?)').run(req.session.user.id, artId);
  const count = db.prepare('SELECT COUNT(*) AS total FROM likes WHERE art_id = ?').get(artId).total;
  res.status(201).json({ success: true, count });
});

module.exports = router;
