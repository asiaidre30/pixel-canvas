const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const Database = require('better-sqlite3');

const dataDirectory = path.join(__dirname, 'data');
const databasePath = process.env.DATABASE_PATH || path.join(dataDirectory, 'pixel_canvas.db');
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const db = new Database(databasePath);

db.pragma('journal_mode = WAL');

const initializeDatabase = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS art (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      title TEXT NOT NULL,
      pixels_json TEXT NOT NULL,
      theme TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reported INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL,
      art_id INTEGER NOT NULL,
      PRIMARY KEY (user_id, art_id),
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(art_id) REFERENCES art(id)
    );

    CREATE TABLE IF NOT EXISTS shared_board (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      pixels_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const emptyBoard = Array.from({ length: 32 }, () => Array(32).fill('#ffffff'));
  db.prepare('INSERT OR IGNORE INTO shared_board (id, pixels_json) VALUES (1, ?)').run(JSON.stringify(emptyBoard));

  const adminUsername = (process.env.ADMIN_USERNAME || '').trim();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (!adminUsername || !adminPassword) return;

  const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get(adminUsername);

  if (!existingAdmin) {
    const passwordHash = bcrypt.hashSync(adminPassword, 10);
    db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(adminUsername, passwordHash);
  }
};

module.exports = {
  db,
  initializeDatabase,
};
