# Workout Tracker

A personal workout and weight logging PWA (Progressive Web App) built with React + Vite.

---

## Setup & Running Locally

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or higher
- npm (comes with Node.js)

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Run locally (development)
npm run dev
# → Open http://localhost:5173 in your browser

# 3. Build for production
npm run build

# 4. Preview the production build
npm run preview
```

---

## Deploying to Vercel (free, ~5 minutes)

1. Push this folder to a GitHub repository
2. Go to [vercel.com](https://vercel.com) and sign up/log in with GitHub
3. Click **"Add New Project"** → import your repo
4. Leave all settings as default → click **Deploy**
5. Vercel gives you a live URL like `https://workout-tracker-abc.vercel.app`

---

## Adding to iPhone Home Screen (PWA)

Once deployed to Vercel:

1. Open the Vercel URL in **Safari** on your iPhone
2. Tap the **Share** button (box with arrow pointing up)
3. Tap **"Add to Home Screen"**
4. Tap **Add**

The app will appear on your home screen and launch fullscreen, just like a native app.

---

## App Icons

The PWA requires icon files in the `/public` folder:
- `public/pwa-192.png` — 192×192px icon
- `public/pwa-512.png` — 512×512px icon
- `public/favicon.svg` — browser tab icon

You can generate these from any image at [realfavicongenerator.net](https://realfavicongenerator.net) or [maskable.app](https://maskable.app).

---

## Data Storage

All data is stored in **localStorage** on each device. Use the **Settings → Export** feature to download CSV backups, and **Settings → Import** to restore or move data between devices.

---

## Project Structure

```
workout-app/
├── index.html          # HTML entry point (PWA meta tags)
├── vite.config.js      # Vite + PWA plugin config
├── package.json
└── src/
    ├── main.jsx        # React root
    └── App.jsx         # Entire application
```
