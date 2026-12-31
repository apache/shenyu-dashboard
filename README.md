# Apache ShenYu Dashboard

![build](https://github.com/apache/shenyu-dashboard/workflows/build/badge.svg)
[![Contribute with Gitpod](https://img.shields.io/badge/Contribute%20with-Gitpod-908a85?logo=gitpod&color=green)](https://gitpod.io/#https://github.com/apache/shenyu-dashboard)

## Overview

Apache ShenYu Dashboard is frontend of a management background for [Apache ShenYu](https://github.com/apache/shenyu). The API interface is in the [Apache Shenyu Admin](https://github.com/apache/shenyu/tree/master/shenyu-admin) module.

## Prerequisite

- Node.js 22.22.2+ in the 22 LTS line, 24.15.0+ in the 24 LTS line (recommended),
  or 26+ (CI builds on 22 and 24). Run `nvm use`
  if you manage Node.js with nvm; the version is recorded in `.nvmrc`.

## How to Build

### Configuration

The Vite development server runs at `http://127.0.0.1:8000` and proxies API
requests to `http://localhost:9095`. Override the backend with
`SHENYU_ADMIN_URL=http://127.0.0.1:19095 npm start`. `npm run start:no-proxy`
disables the backend proxy; the obsolete Roadhog mock file (whose `mock/` inputs
were absent) is no longer loaded. It is not an offline mock backend.

Production assets use relative URLs under `static/`, with hash routing. The
`httpPath` element keeps Admin's Thymeleaf `${domain}` binding; standalone serving
falls back to same-origin relative APIs. Deploy the entire `dist/` directory,
including `index.html` and `static/`, without rewriting chunk names.

### Develop Environment

```shell
# install dependencies in this project root path.
npm ci
# start
npm start
```

### Production Environment

```shell
# install dependencies in this project root path.
npm ci
# build for production
npm run build

# copy to apache-shenyu-admin
cp -rf dist/* shenyu-admin/src/main/resources/static/
```

### Matching-condition editor compatibility

The selector and rule editors use the version 1 Admin catalog when
`GET /matching-conditions?version=1` is available. Older Admin versions and
unrecognized catalog versions use the existing dictionary choices. With the
catalog, select **Request path**, **HTTP method** and **Request header** to
configure conditions such as `/orders/**` (Ant path pattern), `GET` (equals)
and `X-Tenant` (equals). A literal prefix uses ordinary text such as
`/orders/`. Keep each condition in its own row and select AND to require all
three. Existing custom values remain visible when editing or copying a row.
If a source change would replace a configured name or operator, the editor
shows the change before applying it. When Admin enables strict condition
validation, rejected writes display the returned field errors on the submitted
rows, leaving the rest of the form available for editing. The v1 Admin contract
returns up to four diagnostics in the form `conditions[i].field=CODE` after
`Matching condition validation failed: `. Other errors use the form-level warning.
Admin requires a
nonempty field name on the wire, including for sources that ignore the name.
New fixed-source conditions use `/`. Previously saved names are preserved;
a row with a missing placeholder can be repaired in the editor.

### Import matching conditions from a request

In a custom selector or rule, choose **Import from request**. Paste either
sample below and click **Parse**.

```sh
curl 'https://api.example.com/orders/123?tenant=gray' \
  -H 'X-Version: v2'
```

```http
GET /orders/123?tenant=gray HTTP/1.1
Host: api.example.com
X-Version: v2
```

Both samples select the exact path `/orders/123` and method `GET`. To match
only the gray tenant, also check **Query tenant** and use AND in the editor.
The host, headers, query parameters and cookies are opt-in. Remove secrets
from the sample first. Selected values become part of the saved configuration.

**Apply selected** replaces the untouched blank row or adds conditions to
the ones you already have, skipping equivalent entries. Check the editor's
AND/OR setting and save the form to publish the change. **Cancel** discards
the preview. Parsing runs locally without executing cURL or sending a request.

* Paste one HTTP(S) URL or use `--url`. Quotes and line continuations work.
  Use `-H`/`--header` for headers and `-b`/`--cookie` for inline cookies.
  Inline `-d`/`--data` or `--data-raw` implies POST unless `-X`/`--request`
  specifies a method. The last explicit method wins. The body produces no
  matching conditions.
* Raw HTTP accepts an absolute URL or a path starting with `/`. Include
  `Host` for a domain condition and separate the body with a blank line.
  Review host overrides and repeated fields. The importer uses the first
  value of a repeated query parameter or header and keeps path escapes intact.
* Samples are limited to 65,536 UTF-16 code units. Check the warnings before
  applying a partial draft. Only the first URL and transfer are considered.
  Files are never read. For `-G`/`--get` or `-I`/`--head`, paste the resulting
  HTTP request to make the target and method explicit. A selector import
  needs a parseable path.

After Dashboard changes merge, the [build synchronization workflow](.github/workflows/sync-to-main.yml)
builds the frontend and opens a PR with the assets in ShenYu Admin.

## Tests

Install dependencies with `npm ci`, then run:

```shell
# Run all unit/component tests once and exit (also available as npm test).
npm run test:unit

# Run tests under src/components only.
npm run test:component

# Run a single test file.
npm run test:unit -- src/components/Authorized/CheckPermissions.test.js

# Run all tests and generate coverage reports.
npm run test:coverage

# Opt into interactive watch mode while developing.
npm run test:watch
```

These tests use Jest and jsdom; no ShenYu Admin backend, development server, browser
installation, or credentials are required. Test files live next to their source
as `*.test.js` or `*.spec.js`. Jest 29 uses explicit Babel env and React presets independently of Vite's
browser build configuration. Render tests use React Testing Library 16 with
the current React 18 stack.

The build workflow runs `npm run test:coverage` on pull requests. A failing test
returns a nonzero exit code and fails the job. Coverage includes untested JavaScript
source files; view `coverage/index.html` locally or download the
`unit-test-coverage` CI artifact. LCOV and JSON summary reports are also generated.
This is an initial baseline, with no coverage threshold imposed yet.

### Browser regression tests

Start Docker locally. After `npm ci`, install Chromium. Use the first test command to reproduce the PR checks or the second for all browser cases.

```shell
npx playwright install --no-shell chromium
npm run test:e2e -- login.spec.mjs selector-rule.spec.mjs
npm run test:e2e
```

Playwright signs in, reloads the dashboard and checks that Admin returns the
user's menu. The command builds `dist/` and mounts it read-only in a fresh
Admin container on a random loopback port. The fixture waits for
`/actuator/health` to report `UP`. Admin's in-memory H2 schema seeds the
`admin` / `123456` account and default namespace. Teardown removes the
container and its data after each test, including failures.

`tests/e2e/admin.mjs` pins the [Admin build](https://github.com/apache/shenyu/commit/617d586506c159e38305bb0b8712beaa1fc53a51)
by digest. When updating the pin, choose a build that supports
[encrypted login](docs/password-encryption.md) and run
`npm run test:e2e -- --repeat-each=2` to check isolation.
For failures, look under `test-results/` for `admin.log`, a screenshot and
`trace.zip`. Open the trace with `npx playwright show-trace <path-to-trace.zip>`.

The [browser workflow](.github/workflows/browser.yml) checks login and the
Mock selector/rule lifecycle on relevant pull requests. The full suite runs
on Mondays at 03:31 UTC in the upstream repository. To run it on demand,
choose **Actions → Dashboard browser tests → Run workflow**. It also exercises
session expiry, plugin configuration, namespace changes and unchanged saves.
The 401 and network-error cases in `errors.spec.mjs` inject failures in the
browser. They check UI recovery without requiring an Admin outage.

CI retains failed screenshots for three days. Logs and traces may contain
request data, so reproduce locally to inspect those files. For an Admin
startup timeout, check Docker and the pinned image first. For a browser
failure, compare the failing assertion with the screenshot and trace. Add a
focused regression for each behavior fix. Prefer a unit or interaction test
unless the behavior depends on the packaged UI and a live backend.

### Migration from the old test commands

`npm test` now runs the unit/component suite once. `npm run test:all` is retained
as an alias for that same suite and no longer starts a development server.
Use `npm run test:watch` explicitly for watch mode.

The old Puppeteer home/login examples, development-server test runner, and browser
dependency installation script were removed. They asserted Ant Design Pro content
and outdated login behavior rather than current ShenYu workflows (see
[issue #652](https://github.com/apache/shenyu-dashboard/issues/652)). Further
browser workflows are tracked in
[issue #657](https://github.com/apache/shenyu-dashboard/issues/657).

## UI migration

See the [Semi Design migration stages](docs/semi-migration.md) for the metadata
editor pilot, compatibility constraints, validation and later migration scope.

## Build tooling

Vite 7 replaces Roadhog/Webpack. Use a Node version from the prerequisites above, `npm run build`
for production and `npm run preview` for a local static preview (no API proxy).
`npm run analyze` adds source maps; it is not a bundle-size benchmark.
`npm run site` builds and publishes the dashboard to gh-pages when explicitly run.
The previous unused Roadhog API-doc generator is removed.

Bound Less styles use `.module.less`; `src/index.less` remains a global stylesheet. Babel handles legacy decorators before JSX transformation.
Jest remains independent with explicit Babel presets. The build emits a manifest
at `dist/.vite/manifest.json` for inspecting lazy chunks and deployment assets.
