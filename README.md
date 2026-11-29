# Pixel Canvas

Pixel Canvas is a collaborative pixel-art app. People can draw together on one live board, save individual pieces, and share them in a community gallery.

## Features

- Shared 32×32 canvas with live Socket.IO updates
- Server-validated, rate-limited drawing events
- Shared canvas saved in SQLite and restored after a server restart
- Color palette, eraser, daily creative prompt, and online count
- Username/password signup and login with hashed passwords
- Artwork gallery with likes, reports, and admin-only deletion
- Responsive home, drawing, gallery, and account pages

## Local setup

```bash
npm install
cp .env.example .env
npm start
```

Open `http://localhost:3000`. To draw with others on the same Wi-Fi, share the host computer's local network address and make sure its firewall allows the app's port.

Set a unique `SESSION_SECRET` in `.env`. To configure admin access, set both `ADMIN_USERNAME` and `ADMIN_PASSWORD` before starting the app.

Run the API integration checks with `npm test`.

## Render deployment

The root `render.yaml` configures a free Node web service with Socket.IO and a generated production session secret. In the Render Dashboard, create a Blueprint from this repository and deploy the `pixel-canvas` service.

The free service uses an ephemeral filesystem: SQLite accounts, saved art, and shared-board changes can be erased when the service restarts, redeploys, or spins down. Free services also spin down after inactivity and can take about a minute to wake. Use a paid Render service with a persistent disk before relying on saved data.

## Notes

- Account passwords must contain at least 8 characters.
- The database is stored locally in `data/pixel_canvas.db` and is ignored by git.
- For a public deployment, configure production secrets and use a persistent disk for the SQLite database.
