const authLink = document.getElementById('authLink');
const mobileAuthLink = document.getElementById('mobileAuthLink');
const onlineCountNode = document.getElementById('onlineCount');

const safeText = (value) => value == null ? '' : String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[char]));

const fetchJson = async (url, options = {}) => {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong.');
  }

  return data;
};

const updateAuthLink = (user) => {
  [authLink, mobileAuthLink].filter(Boolean).forEach((link) => {
    if (user) {
      link.textContent = 'Log out';
      link.href = '#';
      link.onclick = async (event) => {
        event.preventDefault();
        try {
          await fetchJson('/api/auth/logout', { method: 'POST' });
          window.location.href = '/';
        } catch (error) {
          alert(error.message);
        }
      };
    } else {
      link.textContent = link === mobileAuthLink ? 'Log in / Sign up' : 'Log in';
      link.href = '/login';
      link.onclick = null;
    }
  });
};

const setupNavigation = () => {
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.getElementById('primaryNavigation');
  if (!toggle || !menu) return;

  toggle.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    toggle.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');
    menu.classList.toggle('open', !expanded);
  });

  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      menu.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open navigation');
    }
  });
};

const setupAuthTabs = () => {
  const loginTab = document.getElementById('loginTab');
  const signupTab = document.getElementById('signupTab');
  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const heading = document.getElementById('authHeading');
  const description = document.getElementById('authDescription');
  if (!loginTab || !signupTab || !loginForm || !signupForm) return;

  const selectMode = (mode) => {
    const signingUp = mode === 'signup';
    loginTab.classList.toggle('active', !signingUp);
    signupTab.classList.toggle('active', signingUp);
    loginTab.setAttribute('aria-selected', String(!signingUp));
    signupTab.setAttribute('aria-selected', String(signingUp));
    loginForm.hidden = signingUp;
    signupForm.hidden = !signingUp;
    heading.textContent = signingUp ? 'Join Pixel Canvas' : 'Welcome back';
    description.textContent = signingUp ? 'Create your account to save and share art.' : 'Log in to continue creating.';
  };

  loginTab.addEventListener('click', () => selectMode('login'));
  signupTab.addEventListener('click', () => selectMode('signup'));
};

const setupPasswordToggles = () => {
  document.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;

      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      button.textContent = showing ? 'Show' : 'Hide';
      button.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });
  });
};

const loadSession = async () => {
  try {
    const { user } = await fetchJson('/api/session');
    updateAuthLink(user);
    return user;
  } catch (error) {
    updateAuthLink(null);
    return null;
  }
};

const updateOnlineCount = async () => {
  try {
    const { onlineCount } = await fetchJson('/api/online-count');
    if (onlineCountNode) {
      onlineCountNode.textContent = `Online: ${onlineCount}`;
    }
  } catch (error) {
    if (onlineCountNode) {
      onlineCountNode.textContent = 'Online: --';
    }
  }
};

const loadTheme = async () => {
  const themeText = document.getElementById('themeText');
  if (!themeText) return;

  try {
    const { theme } = await fetchJson('/api/theme');
    themeText.textContent = theme;
  } catch (error) {
    themeText.textContent = 'Daily theme unavailable';
  }
};

const createArtworkCard = (art, user) => {
  const card = document.createElement('article');
  card.className = 'art-card';

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  let pixels = [];
  try {
    pixels = JSON.parse(art.pixels_json || '[]');
  } catch (error) {
    pixels = [];
  }
  const cellSize = canvas.width / 32;

  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      const color = /^#[0-9a-f]{6}$/i.test(pixels[y]?.[x] || '') ? pixels[y][x] : '#ffffff';
      ctx.fillStyle = color;
      ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    }
  }

  const title = document.createElement('h3');
  title.textContent = art.title;

  const meta = document.createElement('p');
  meta.innerHTML = `By <strong>${safeText(art.owner || 'Unknown')}</strong> · ${safeText(art.theme || 'General')}`;

  const actions = document.createElement('div');
  actions.className = 'art-actions';

  const likeButton = document.createElement('button');
  likeButton.type = 'button';
  likeButton.className = 'secondary-button';
  likeButton.textContent = `♡ ${Number(art.like_count || 0)} · Like`;
  likeButton.addEventListener('click', async () => {
    if (!user) {
      window.location.href = '/login';
      return;
    }

    try {
      const result = await fetchJson(`/api/gallery/like/${art.id}`, { method: 'POST' });
      likeButton.textContent = `♥ ${result.count} · Liked`;
      likeButton.disabled = true;
    } catch (error) {
      alert(error.message);
    }
  });

  const reportButton = document.createElement('button');
  reportButton.type = 'button';
  reportButton.className = 'ghost-button';
  reportButton.textContent = art.reported ? 'Reported' : 'Report';
  reportButton.disabled = Boolean(art.reported);
  reportButton.addEventListener('click', async () => {
    try {
      await fetchJson(`/api/gallery/report/${art.id}`, { method: 'POST' });
      reportButton.textContent = 'Reported';
      reportButton.disabled = true;
    } catch (error) {
      alert(error.message);
    }
  });

  actions.appendChild(likeButton);
  actions.appendChild(reportButton);

  const adminDelete = document.createElement('button');
  adminDelete.type = 'button';
  adminDelete.className = 'danger-button';
  adminDelete.textContent = 'Delete';
  adminDelete.style.display = user && user.isAdmin ? 'inline-block' : 'none';
  adminDelete.addEventListener('click', async () => {
    const confirmed = window.confirm('Delete this art?');
    if (!confirmed) return;

    try {
      await fetchJson(`/api/gallery/delete/${art.id}`, { method: 'POST' });
      card.remove();
    } catch (error) {
      alert(error.message);
    }
  });

  actions.appendChild(adminDelete);
  card.appendChild(canvas);
  card.appendChild(title);
  card.appendChild(meta);
  card.appendChild(actions);

  return card;
};

const loadGallery = async () => {
  const galleryGrid = document.getElementById('galleryGrid');
  const galleryStatus = document.getElementById('galleryStatus');
  if (!galleryGrid) return;

  try {
    const user = await loadSession();
    const { art } = await fetchJson('/api/gallery/all');

    galleryGrid.innerHTML = '';
    if (!art.length) {
      galleryStatus.textContent = 'No art yet. Start drawing and be the first to share a piece.';
      return;
    }

    galleryStatus.textContent = `${art.length} ${art.length === 1 ? 'piece' : 'pieces'} shared`;
    art.forEach((piece) => {
      galleryGrid.appendChild(createArtworkCard(piece, user));
    });
  } catch (error) {
    if (galleryStatus) {
      galleryStatus.textContent = error.message;
    }
  }
};

const setupLoginForm = (formId, endpoint, messageId) => {
  const form = document.getElementById(formId);
  const message = document.getElementById(messageId);

  if (!form || !message) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    submitButton.disabled = true;
    message.textContent = 'Please wait…';

    try {
      await fetchJson(`/api/auth/${endpoint}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      message.textContent = 'You’re all set. Taking you to the canvas…';
      window.location.href = '/canvas';
    } catch (error) {
      message.textContent = error.message;
      submitButton.disabled = false;
    }
  });
};

const setupCanvasPage = async () => {
  const saveButton = document.getElementById('saveArtButton');
  const titleInput = document.getElementById('artTitle');
  const saveStatus = document.getElementById('saveStatus');
  const artPreview = document.getElementById('artPreview');
  const themeLabel = document.getElementById('themeLabel');

  if (!saveButton) return;

  const user = await loadSession();
  if (!user) {
    saveStatus.textContent = 'Log in to save art to the gallery.';
  }

  try {
    const { theme } = await fetchJson('/api/theme');
    window.currentTheme = theme;
    if (themeLabel) themeLabel.textContent = theme;
  } catch (error) {
    window.currentTheme = 'General';
    if (themeLabel) themeLabel.textContent = 'General';
  }

  saveButton.addEventListener('click', async () => {
    if (!user) {
      window.location.href = '/login';
      return;
    }

    const title = (titleInput?.value || '').trim();
    if (!title) {
      saveStatus.textContent = 'Give your artwork a title before saving.';
      titleInput?.focus();
      return;
    }

    const pixels = window.pixelCanvasData || [];
    saveButton.disabled = true;
    try {
      const response = await fetchJson('/api/gallery/save', {
        method: 'POST',
        body: JSON.stringify({
          title,
          pixels_json: JSON.stringify(pixels),
          theme: window.currentTheme || 'General',
        }),
      });

      saveStatus.textContent = 'Saved to the community gallery!';
      if (artPreview) {
        artPreview.textContent = `Saved as #${response.artId}`;
      }
      titleInput.value = '';
    } catch (error) {
      saveStatus.textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  });
};

const initialize = async () => {
  setupNavigation();
  setupAuthTabs();
  setupPasswordToggles();
  await loadSession();
  await updateOnlineCount();

  if (document.getElementById('loginForm')) {
    setupLoginForm('loginForm', 'login', 'loginMessage');
  }

  if (document.getElementById('signupForm')) {
    setupLoginForm('signupForm', 'signup', 'signupMessage');
  }

  if (document.getElementById('galleryGrid')) {
    loadGallery();
  }

  if (document.getElementById('saveArtButton')) {
    setupCanvasPage();
  }

  if (document.getElementById('themeText')) {
    loadTheme();
  }
};

initialize();
setInterval(updateOnlineCount, 5000);
