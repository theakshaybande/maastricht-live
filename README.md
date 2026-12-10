# Maastricht Live

**An illustrated, interactive map of Maastricht with live Arriva bus tracking.**

🌐 **Live app:** https://maastrichtlive.beastsalmanack.com  
🧪 **Firebase preview URL:** https://maastricht-live.web.app  
📦 **Repository:** https://github.com/theakshaybande/maastricht-live

Maastricht Live is a public web application designed to make the city feel alive and easier to explore. It combines an illustrated, miniature-style city map, recognizable Maastricht landmarks, and live public-transport information in one browser-based experience.

## What it does

- **Explore Maastricht on an interactive map.** The map is powered by MapLibre GL.
- **Discover city landmarks.** Browse curated landmark locations and move the map to places of interest.
- **Follow live buses.** The app displays Arriva vehicles using Dutch OVapi transit data when the upstream feed is available.
- **Inspect routes and stops.** Select transit routes, view route geometry, inspect stops and check departure information where data is available.
- **Use the app on desktop or mobile.** The interface is built as a responsive web application.

Live transport information depends on upstream data availability and freshness. If the OVapi feed is delayed, unavailable or rate-limited, bus information may be stale or temporarily unavailable. The app should not be treated as the authoritative source for time-critical travel decisions; check the operator's official information when necessary.

## Technology

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript |
| Build tooling | Vite |
| Map rendering | MapLibre GL |
| Styling | Tailwind CSS |
| Backend/API | Node.js, Express, TypeScript |
| Transit data | Dutch OVapi data |
| Hosting | Firebase Hosting |
| API runtime | Google Cloud Run |
| Source control | GitHub |

## Architecture

The production frontend is built into `dist/` and served by Firebase Hosting.

Requests under `/api/**` are rewritten by Firebase Hosting to the existing Cloud Run service:

- **Service:** `maastricht-live`
- **Region:** `europe-west1`

All other paths fall back to `/index.html` for client-side application routing.

The Firebase configuration explicitly targets the `maastricht-live` Hosting site in project `pragmatic-circle-rrtgb`. This is a separate Hosting site from the project's default site used by other applications. Take care to preserve this target when deploying.

## Run locally

### Requirements

- Node.js (use a current supported LTS release)
- npm

### Install and start

```bash
git clone https://github.com/theakshaybande/maastricht-live.git
cd maastricht-live
npm install
npm run dev
```

The development server starts on port `3000` by default. Open the local URL printed in the terminal.

### Environment configuration

The project includes `.env.example`. Copy it to `.env` and review the values before running the backend:

```bash
cp .env.example .env
```

Available example settings:

| Variable | Purpose |
|---|---|
| `APP_URL` | Public application URL used for self-referential links and the server User-Agent |
| `PORT` | Server port; Cloud Run injects this automatically |
| `GEOCODING_PROVIDER_URL` | Optional Nominatim-compatible geocoding endpoint |
| `GEOCODING_ENABLED` | Enables or disables the server-side geocoding proxy |

Update `APP_URL` to the current production domain when configuring a production environment. Do not commit real credentials, private tokens or production secrets. The `.env* ` ignore rule excludes local environment files while allowing `.env.example`.

## Build, lint and tests

```bash
npm run build
npm run lint
npm test
```

- `npm run build` creates the production frontend in `dist/`.
- `npm run lint` runs the TypeScript compiler without emitting files.
- `npm test` runs the Node test suite under `src/tests/`.

## Production deployment

The current release process is manual: synchronize changes to GitHub, pull the latest `main` branch in Cloud Shell, build, then deploy the dedicated Hosting target.

From Google Cloud Shell:

```bash
cd ~/maastricht-live
git pull --ff-only origin main
npm install
npm run build
firebase deploy --project pragmatic-circle-rrtgb --only hosting:maastricht-live
```

The command above deploys **Firebase Hosting only**. It does not deploy changes to the Cloud Run backend. If backend code or backend configuration changes, deploy the Cloud Run service separately using the project's approved Cloud Run release procedure.

### Deployment safety

- Confirm the current directory is `~/maastricht-live` before running deployment commands.
- Keep `firebase.json` configured with `"site": "maastricht-live"`.
- Use the explicit target `--only hosting:maastricht-live`.
- Do not use a broad Hosting deployment command or change the default Firebase site target.
- Never put secrets in GitHub, frontend source, or the built `dist/` directory.

## Project structure

```text
.
├── public/                 # Static public assets
├── src/
│   ├── components/         # Shared interface components
│   ├── configuration/     # Maastricht map and landmark configuration
│   ├── features/           # Landmark, search and transit features
│   ├── map/                # MapLibre map, controls and styles
│   ├── services/           # API and transit data clients
│   ├── server/             # Express API implementation
│   └── tests/              # Automated tests
├── dist/                   # Generated production frontend (not source)
├── firebase.json           # Hosting site, rewrites and headers
├── .firebaserc             # Firebase project selection
├── package.json
├── server.ts               # Express/Vite application entry point
└── vite.config.ts
```

## Data, attribution and operational notes

- Public-transport information is sourced through Dutch OVapi services. Availability, update frequency and coverage are subject to the upstream provider.
- MapLibre GL is used for map rendering. Review the configured map style and tile provider terms and attribution requirements before changing providers or styles.
- Geocoding uses a Nominatim-compatible provider configuration. Respect the selected provider's usage policy, attribution requirements and rate limits.
- Do not assume that all map tiles, transit feeds or geocoding services are unrestricted or guaranteed to be available.

## Contributing and development workflow

1. Create a feature branch for substantial changes.
2. Make and test changes locally or in the connected development environment.
3. Run the build, lint and relevant tests.
4. Push the changes to GitHub.
5. Review the production diff and deploy the dedicated Firebase Hosting target when ready.

For production incidents, first check Firebase Hosting release status, Cloud Run health/logs, browser network errors and upstream transit-data availability before changing DNS or redeploying infrastructure.

---

Built as a Beast Almanack project.

**Maastricht Live: see the city come alive.**
