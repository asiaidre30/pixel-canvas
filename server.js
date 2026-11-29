const express = require('express');
const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const crypto = require('crypto');
const session = require('express-session');
const { Server } = require('socket.io');
const { db, initializeDatabase } = require('./db');
const authRoutes = require('./routes/auth');
const galleryRoutes = require('./routes/gallery');
const themeRoutes = require('./routes/theme');
const { getDailyTheme } = require('./theme');

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  (process.env.NODE_ENV === 'production'
    ? null
    : crypto.randomBytes(32).toString('hex'));

if (!SESSION_SECRET) {
  throw new Error('SESSION_SECRET is required in production');
}
const GRID_SIZE = 32;
const PALETTE = [
  '#000000', '#ffffff', '#ff6b6b', '#feca57', '#48dbfb', '#1dd1a1', '#5f27cd', '#ff9ff3',
  '#ff9f43', '#2e86de', '#10ac84', '#f368e0', '#576574', '#c8d6e5', '#ee5253', '#8395a7'
];

const createEmptyBoard = () =>
  Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill('#ffffff'));

let board;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  })
);

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/canvas', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'canvas.html'));
});

app.get('/gallery', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'gallery.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/api/session', (req, res) => {
  if (!req.session.user) {
    return res.json({ user: null });
  }

  const adminUsername = (process.env.ADMIN_USERNAME || '').trim();
  res.json({
    user: {
      ...req.session.user,
      isAdmin: Boolean(adminUsername && req.session.user.username === adminUsername),
    },
  });
});

app.get('/api/online-count', (req, res) => {
  res.json({ onlineCount: io.engine.clientsCount });
});

app.get('/api/theme', (req, res) => {
  res.json({ theme: getDailyTheme() });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/theme', themeRoutes);

initializeDatabase();
board = JSON.parse(db.prepare('SELECT pixels_json FROM shared_board WHERE id = 1').get().pixels_json);

io.on('connection', (socket) => {
  io.emit('presence:update', { onlineCount: io.engine.clientsCount });
  socket.emit('board:init', {
    pixels: board,
    gridSize: GRID_SIZE,
    palette: PALETTE,
  });

  socket.on('pixels:update', (updates, acknowledge) => {
    const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
    if (!Array.isArray(updates) || updates.length === 0 || updates.length > 64) {
      respond({ ok: false });
      return;
    }

    const validUpdates = updates.filter((pixel) =>
      pixel &&
      Number.isInteger(pixel.x) &&
      Number.isInteger(pixel.y) &&
      pixel.x >= 0 &&
      pixel.x < GRID_SIZE &&
      pixel.y >= 0 &&
      pixel.y < GRID_SIZE &&
      PALETTE.includes(pixel.color)
    );
    if (validUpdates.length !== updates.length) {
      respond({ ok: false });
      return;
    }

    const now = Date.now();
    const recentPaints = (socket.data.paintTimes || []).filter((time) => now - time < 1000);
    if (recentPaints.length >= 25) {
      socket.data.paintTimes = recentPaints;
      respond({ ok: false, retry: true });
      return;
    }

    socket.data.paintTimes = [...recentPaints, now];
    for (const { x, y, color } of validUpdates) {
      board[y][x] = color;
    }
    db.prepare('UPDATE shared_board SET pixels_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1')
      .run(JSON.stringify(board));
    socket.broadcast.emit('pixels:update', validUpdates);
    respond({ ok: true });
  });

  socket.on('board:clear', () => {
    board = createEmptyBoard();
    db.prepare('UPDATE shared_board SET pixels_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1')
      .run(JSON.stringify(board));
    io.emit('board:clear');
  });

  socket.on('disconnect', () => {
    io.emit('presence:update', { onlineCount: io.engine.clientsCount });
  });
});

server.listen(PORT, () => {
  console.log(`Pixel Canvas is running at http://localhost:${PORT}`);
});
