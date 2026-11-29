const express = require('express');
const { THEMES, getDailyTheme } = require('../theme');

const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    theme: getDailyTheme(),
    themes: THEMES,
  });
});

module.exports = router;
