# Thantra Nous

Bilingual (English & Sinhala) smart study workspace with an adaptive planner, syllabus tracking, virtual physics and chemistry lab, past-paper hub, and serverless P2P study rooms.

## Run Locally

**Prerequisites:** Node.js `>=22.0.0`

1. Install dependencies:
   `npm install`
2. Start the development server on `http://localhost:3000`:
   `npm run dev`
3. Run checks and tests:
   `npm test`

## Build & Netlify Deployment

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- Routing, WebAssembly MIME types, security headers, and Permissions-Policy rules are preconfigured in `netlify.toml`.
- All workspace state persists locally in your browser (`IndexedDB` + `localStorage`) with JSON backup export/import, while Study Rooms, Peer Leaderboard, Screen Portal, Dictionary lookup, and study music metadata use direct browser APIs and WebRTC P2P.
