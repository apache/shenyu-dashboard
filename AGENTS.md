# AGENTS.md

Guidance for AI-assisted changes and reviews in Apache ShenYu Dashboard.
Follow the existing code and project documentation when working in this repository.

## Project layout

- `src/routes/`: screens grouped by domain.
- `src/models/` and `src/services/`: application state, effects and API calls.
- `src/components/`, `src/layouts/` and `src/common/`: shared UI, layouts and routing.
- `src/locales/`: English and Chinese translations.
- `src/runtime/`: application setup and rendering.
- `tests/`: Jest setup and shared test utilities; most tests live next to source files.
- `docs/`: project-specific design and migration notes.

The dashboard is a React application built with Vite and uses Semi Design and dva.
It communicates with the `shenyu-admin` backend in the Apache ShenYu repository.
Read the relevant route, model, service and tests before changing behavior.

## Development and validation

Use a Node version supported by `package.json` and run `npm ci`. The `.nvmrc`
selects Node 22. See the README for supported versions and setup details.

```sh
npm ci
npm start
npm run test:unit
npm run test:component
npm run test:coverage
npm run lint
npm run build
```

The development server uses port 8000 and proxies API requests to
`http://localhost:9095` by default. `SHENYU_ADMIN_URL` overrides the backend;
`npm run start:no-proxy` disables the proxy. Tests use Jest and jsdom and do not
require a running backend. To run a single test, use for example
`npm run test:unit -- src/components/Authorized/CheckPermissions.test.js`.

The build runs `scripts/verify-dist.mjs` after Vite. Preserve the Admin template
binding, hash routing and relative asset paths described in the README. CI runs
coverage and builds with Node 22 and 24; lint runs with Node 22. Choose validation
appropriate to the change and report commands run, results and relevant omissions.

## Change and review guidance

- Keep changes focused and follow the style and license headers of nearby files.
- Preserve API request and response contracts, permissions and namespace handling
  unless the task explicitly calls for changing them.
- Add or update tests for behavior changes; for fixes, cover the regression.
- Update both `src/locales/en-US.json` and `src/locales/zh-CN.json` when adding
  user-facing translations. Follow the existing `getIntlContent` usage.
- Follow existing Semi Design imports and consult `docs/semi-migration.md` when
  changing migrated components.
- In reviews, check behavior, tests, translations and Admin integration. Report
  actionable findings with their location, conditions and impact; distinguish
  verified failures from open questions.
- Keep the pull request focused, explain the change and its validation, and link
  any relevant issue. Do not claim tests passed unless they were actually run.
