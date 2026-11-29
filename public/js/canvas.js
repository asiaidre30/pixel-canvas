const GRID_SIZE = 32;
const socket = io();
const canvas = document.getElementById('pixelCanvas');
const paletteContainer = document.getElementById('palette');
const clearBoardButton = document.getElementById('clearBoardButton');
const ctx = canvas.getContext('2d');

const DEFAULT_PALETTE = [
  '#000000', '#ffffff', '#ff6b6b', '#feca57', '#48dbfb', '#1dd1a1', '#5f27cd', '#ff9ff3',
  '#ff9f43', '#2e86de', '#10ac84', '#f368e0', '#576574', '#c8d6e5', '#ee5253', '#8395a7'
];

let board = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill('#ffffff'));
let currentColor = DEFAULT_PALETTE[0];
let isDrawing = false;
let erasing = false;
const pendingPixels = new Map();

const syncCanvasData = () => {
  window.pixelCanvasData = board.map((row) => [...row]);
};

const createPalette = (colors) => {
  paletteContainer.innerHTML = '';

  colors.forEach((color) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'palette-swatch';
    swatch.title = color;
    swatch.style.background = color;

    if (color === currentColor) {
      swatch.classList.add('active');
    }

    swatch.addEventListener('click', () => {
      currentColor = color;
      erasing = false;
      const eraserButton = document.getElementById('eraserButton');
      eraserButton?.classList.remove('active');
      if (eraserButton) eraserButton.textContent = 'Eraser';
      document.querySelectorAll('.palette-swatch').forEach((button) => {
        button.classList.toggle('active', button === swatch);
      });
    });

    paletteContainer.appendChild(swatch);
  });
};

const drawBoard = () => {
  const cellSize = canvas.width / GRID_SIZE;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const pixelColor = board[y]?.[x] || '#ffffff';
      ctx.fillStyle = pixelColor;
      ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    }
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.06)';
  ctx.lineWidth = 1;

  for (let index = 0; index <= GRID_SIZE; index += 1) {
    const position = index * cellSize;
    ctx.beginPath();
    ctx.moveTo(position, 0);
    ctx.lineTo(position, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, position);
    ctx.lineTo(canvas.width, position);
    ctx.stroke();
  }
};

const paintCell = (event) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  const x = Math.floor(((event.clientX - rect.left) * scaleX) / (canvas.width / GRID_SIZE));
  const y = Math.floor(((event.clientY - rect.top) * scaleY) / (canvas.height / GRID_SIZE));

  if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) {
    return;
  }

  board[y][x] = erasing ? '#ffffff' : currentColor;
  pendingPixels.set(`${x}:${y}`, { x, y, color: board[y][x] });
  syncCanvasData();
  drawBoard();
};

const stopDrawing = () => {
  isDrawing = false;
};

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  isDrawing = true;
  paintCell(event);
});

canvas.addEventListener('pointermove', (event) => {
  if (!isDrawing) {
    return;
  }

  paintCell(event);
});

canvas.addEventListener('pointerup', stopDrawing);
canvas.addEventListener('pointerleave', stopDrawing);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

clearBoardButton.addEventListener('click', () => {
  if (window.confirm('Clear the shared canvas for everyone?')) {
    socket.emit('board:clear');
  }
});

const eraserButton = document.getElementById('eraserButton');
eraserButton?.addEventListener('click', () => {
  erasing = !erasing;
  eraserButton.classList.toggle('active', erasing);
  eraserButton.textContent = erasing ? 'Erasing' : 'Eraser';
});

socket.on('board:init', ({ pixels, palette }) => {
  board = pixels.map((row) => [...row]);
  syncCanvasData();
  createPalette(palette || DEFAULT_PALETTE);
  drawBoard();
});

socket.on('pixels:update', (updates) => {
  for (const { x, y, color } of updates) {
    if (board[y] && x >= 0 && x < GRID_SIZE) board[y][x] = color;
  }
  syncCanvasData();
  drawBoard();
});

socket.on('board:clear', () => {
  board = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill('#ffffff'));
  pendingPixels.clear();
  syncCanvasData();
  drawBoard();
});

setInterval(() => {
  if (!socket.connected || pendingPixels.size === 0) return;

  const updates = Array.from(pendingPixels.values()).slice(0, 64);
  for (const { x, y } of updates) pendingPixels.delete(`${x}:${y}`);

  socket.timeout(2000).emit('pixels:update', updates, (error, result) => {
    if (!error && result?.ok) return;
    for (const pixel of updates) pendingPixels.set(`${pixel.x}:${pixel.y}`, pixel);
  });
}, 40);

socket.on('presence:update', ({ onlineCount }) => {
  const onlineCountNode = document.getElementById('onlineCount');
  if (onlineCountNode && Number.isInteger(onlineCount)) {
    onlineCountNode.textContent = `Online: ${onlineCount}`;
  }
});

createPalette(DEFAULT_PALETTE);
drawBoard();
