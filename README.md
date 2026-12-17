# ResuMatch V2

Tailor a résumé to a specific job, see which requirements have evidence and keep the exact PDF you sent. A local, single-user application for English résumés.

[Watch the 25-second demo](docs/media/demo.mp4) · [Dashboard](docs/media/dashboard.png) · [Mobile editor](docs/media/mobile.png)

![Role-specific evidence next to the live PDF preview](docs/media/editor.png)

## Run locally

Use Node.js 24.13+ and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3200. The dev command builds the client once and starts the server. Rebuild after UI changes. Use npm start for later runs. First launch needs internet to cache a MongoDB 8.0.12 binary. The managed database persists under .data using WiredTiger. No TeX, API key or Docker setup is needed.

- Open Orbit Labs in Sample data. Review the missing term, pin a bullet in Content, then export. In History, restore a draft or download the original PDF.
- Switch to My data, save your name and a career entry with bullets, then create an application. Existing drafts keep separate copies. Refreshing from inventory replaces local content choices. Deleting an application also deletes its saved versions.
- Set PORT or RESUMATCH_DATA in the shell to change defaults. MONGO_URI selects an existing MongoDB server and the resumatch_v2 database. The example environment file is a reference only.
- Optional Docker Compose environment — run `docker compose up --build` instead of npm start. It uses its own volume, a private database service and a loopback web port. Configuration validated only. Container execution remains unverified.

## How it works

![From career inventory to saved export](docs/media/architecture.svg)

A React and TypeScript workspace uses the same matching rules as the Express 5 server. Coverage counts distinct recognized job terms found in skills or enabled bullets before page fitting. Unknown requirements can be missed. A missing skill never gets written into the résumé automatically. This heuristic cannot predict ATS decisions.

The layout engine renders a real US Letter PDF, then searches for the smallest prefix of low-priority bullets to remove in ranked order. Pins survive trimming. If the document still overflows, export stops. The preview uses PDF.js. Each successful export stores a new snapshot and PDF under a unique ID.

## Verification

```sh
npm run lint
npm run build
npm test
docker compose config --quiet
```

Tests exercise matching, validation, real PDF output, pinned overflow and an API round trip with a temporary isolated MongoDB instance. The screenshots and video use fictional data.

## Boundaries and roadmap

Local use only. Separate sample and personal collections prevent accidental mixing. Any user with access to the local service can read both. Protect your device and database backups. Do not expose the server publicly. The built-in Helvetica template targets English text. V1 data is not imported automatically.

Future work includes multilingual fonts, tested container startup, authenticated per-user storage and a benchmark comparing semantic retrieval with keyword matching.

## Credits

Hazem Algendy and Shuwen Luo created the original Northeastern team project, including the inventory, matching and page-fitting workflow. This V2 extension by Shuwen Luo rebuilds the interface, server and PDF pipeline and adds versioned exports. The original implementation and historical deployment notes are archived in [legacy](legacy/README.md) and are not served by V2. See [LICENSE](LICENSE).
