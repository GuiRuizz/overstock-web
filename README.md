# overstock-web

Overstock admin web: warehouse layout, placements and quantities.

Part of Overstock, with `overstock-api`, `overstock-web` and `overstock-app`. Changes reach `main` through pull requests.

## Run locally

Needs Node 24 or later.

```sh
npm ci
npm run dev
```

Open http://localhost:5174. The dev server sends `/api` to `overstock-api` at http://localhost:8090, so the web and the API share one address, as the session cookie requires. In production, a reverse proxy or the API itself must do the same. Use Chrome, Edge or Firefox locally: Safari does not keep `Secure` cookies on `http://localhost`.

## Checks

| Command | Does |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, strict |
| `npm test` | Vitest, with a single worker |
| `npm run api:generate` | Regenerates `src/api/schema.d.ts` from the contract |
| `npm run build` | Production build in `dist/` |

CI runs all of them, fails if the generated client is out of date, and fails on `npm audit` advisories of high or critical severity, development dependencies included.

## API contract

`contract/openapi.yaml` is a copy of the contract in `overstock-api/docs/openapi.yaml`, **version 1.0.0**. Do not edit it here. To update it, copy the new version, run `npm run api:generate`, update the version in this file, and commit the result.
