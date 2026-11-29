const THEMES = [
  'Sunny beach day',
  'Cozy cabin in the woods',
  'City skyline at sunset',
  'Rocket launch into the stars',
  'A garden full of flowers',
  'Mystery forest path',
  'Underwater coral reef',
  'Futuristic robot friend',
  'Snowy mountain morning',
  'Happy tropical bird',
  'Tiny cafe at night',
  'Rainbow after the rain',
  'Ancient temple ruins',
  'Moonlit desert camp',
  'Cartoon cat on a windowsill',
  'Pixel city train station',
  'Volcano island sunrise',
  'Sailing boat on a calm sea',
  'Retro arcade at dusk',
  'A cozy book nook',
  'Dancing lantern festival',
  'Cottage with a big garden',
  'Space explorer on Mars',
  'Dinosaur in the meadow',
  'Golden autumn leaves',
  'Blue whale in the ocean',
  'Tiny village market',
  'Hiking trail through clouds',
  'Hot air balloons at dawn',
  'Forest fairies at twilight',
  'Sunset picnic by the lake',
  'Hidden treasure map'
];

const getDailyTheme = (date = new Date()) => {
  const start = new Date('2024-01-01T00:00:00Z');
  const current = new Date(date);
  const utcStamp = Date.UTC(
    current.getUTCFullYear(),
    current.getUTCMonth(),
    current.getUTCDate()
  );
  const startStamp = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate()
  );

  const dayDifference = Math.floor((utcStamp - startStamp) / 86400000);
  return THEMES[dayDifference % THEMES.length];
};

module.exports = {
  THEMES,
  getDailyTheme,
};
