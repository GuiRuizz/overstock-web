# overstock-web

Overstock admin web: warehouse layout, placements and quantities.

Part of Overstock, with `overstock-api`, `overstock-web` and `overstock-app`. Changes reach `main` through pull requests.

## Run locally

Needs Node 24 or later.

```sh
npm ci
npm run dev
```

Open http://localhost:5174. The dev server sends `/api` to `overstock-api` at http://localhost:8090, so the web and the API share one address, as the session cookie requires. In production, Vercel does the same: `vercel.json` sends `/api` to the API on Railway, and any address without a file to `index.html`. Use Chrome, Edge or Firefox locally: Safari does not keep `Secure` cookies on `http://localhost`.

Sign in as the superadmin, whom a server command of `overstock-api` creates, and register a company with its first administrator.

## Checks

| Command | Does |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, strict |
| `npm test` | Vitest, with a single worker |
| `npm run api:generate` | Regenerates `src/api/schema.d.ts` from the contract |
| `npm run build` | Production build in `dist/` |
| `npm run build:app-viewer` | The 3D view for the app, as one offline page, in `dist-app-viewer/` |

Tests use a mock of the API in `src/test/`, typed from the contract. ESLint keeps it out of application code, and CI checks that the bundle does not contain it.

CI runs all of them, fails if the generated client is out of date, and fails on `npm audit` advisories of high or critical severity, development dependencies included.

## 3D view in the app

`overstock-app` shows the same 3D view, inside a WebView. `src/app-viewer/` is its page. CI builds it and keeps it as the artifact `app-viewer`. To update the app, copy `index.html` from the artifact of a build on `main` to the app, as its README explains.

The app calls `showFloor(scene)` and `lookAtFloor(fromAbove)`. The page answers `ready` or `failed` through the channel `Overstock`. It has no network access and never receives the session token.

## API contract

`contract/openapi.yaml` is a copy of the contract in `overstock-api/docs/openapi.yaml`, **version 2.6.0**. Do not edit it here. To update it, copy the new version, run `npm run api:generate`, update the version in this file, and commit the result.
