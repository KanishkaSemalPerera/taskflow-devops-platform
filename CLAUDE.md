# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

A monorepo for a task-tracker app and its DevOps tooling. Only `backend/` and `frontend/` contain code. `Jenkinsfile`, `docker-compose.yml` and `README.md` are empty, and `.github/workflows/`, `infra/terraform/`, `jenkins/`, `k8s/base/`, `k8s/monitoring/` and `docs/screenshots/` are empty directories reserved for later work. Each app has its own `package.json`; there is no root workspace, so run npm commands inside `backend/` or `frontend/`.

## Commands

Backend (`backend/`, Node 22, CommonJS):

```bash
npm run dev                                   # node --watch src/server.js (port 8080)
npm start
npm test                                      # jest --coverage; fails under 80% statements/branches/functions/lines
npx jest tests/app.test.js                    # one test file
npx jest -t 'PATCH /api/tasks/:id'            # tests whose name matches
npm run lint                                  # ESLint 9 flat config
AWS_ENDPOINT_URL=http://localhost:4566 AUTO_CREATE=true npm run dev   # against Floci, creating table + bucket
```

Frontend (`frontend/`, React 19 + Vite, ES modules):

```bash
npm run dev       # http://localhost:5173
npm run build     # dist/
npm run preview
npm run lint
```

The frontend has no tests.

## Backend architecture (taskflow-api)

- `src/config.js` reads every env var once, when the module loads: `PORT`, `AWS_REGION`, `AWS_ENDPOINT_URL`, `TABLE_NAME`, `BUCKET_NAME`, `CORS_ORIGIN`, `APP_VERSION`, `AUTO_CREATE`, `LOG_LEVEL`. When `NODE_ENV=test` (which Jest sets), the pino logger defaults to `silent`.
- `src/db.js` creates single shared AWS SDK v3 clients when it loads: `ddb` (DynamoDBClient), `docClient` (lib-dynamodb DocumentClient) and `s3` (always `forcePathStyle: true`). When `AWS_ENDPOINT_URL` is set and `AWS_ACCESS_KEY_ID` is not, it uses dummy `test`/`test` credentials for the local emulator (Floci). It also exports `ensureResources()` (creates the table and bucket if missing) and `destroy()`.
- `src/app.js` exports the Express 5 app without starting it, and Express 5 forwards rejected promises from async handlers to the error handler, so handlers have no try/catch except where they map an error to a status. A task is `{id, title, done, createdAt}`. `POST /api/tasks` writes to DynamoDB and also copies the task to S3 at `tasks/<id>.json`; `DELETE` removes both. `PATCH` uses `ConditionExpression: attribute_exists(id)` and maps `ConditionalCheckFailedException` to 404. `GET /api/tasks` reads every Scan page and sorts in memory. `/health` must never call AWS; `/ready` calls DescribeTable.
- `src/metrics.js` uses its own prom-client `Registry`, not the global one. The `route` label is the matched route pattern (for example `/api/tasks/:id`), or `unmatched` for unknown paths, so the number of label values stays small.
- `src/server.js` exports `start({port})`, which returns `{server, shutdown}`. Code at the bottom of the file starts the server and handles SIGTERM/SIGINT only when the file is run directly (`require.main === module`), so tests can call `start()` themselves. With `AUTO_CREATE=true`, `ensureResources()` runs before the server starts listening.

### Testing pattern (important)

The tests mock AWS with `aws-sdk-client-mock`, and there are two ways to set the mocks up:

- `tests/app.test.js` loads modules normally and mocks the client **classes** (`mockClient(DynamoDBDocumentClient)` and so on) before requiring `src/app`.
- `tests/db.test.js` and `tests/server.test.js` need a different environment for each test, and config is read when modules load, so they use `jest.isolateModules`. That gives each test its own copy of the AWS SDK, so mocking the class would miss it. Inside the isolate, these tests require the SDK command classes and `src/db`, then mock the **instances** (`mockClient(db.ddb)`, `mockClient(db.s3)`). Use this pattern in any new test that changes env vars.

## Frontend architecture (taskflow-ui)

- `VITE_API_URL` (default `http://localhost:8080`) is fixed when the app is built, not read at runtime.
- `src/api.js` and `src/demoStore.js` offer the same task functions (`listTasks`, `createTask`, `updateTask`, `deleteTask`). `App.jsx` uses one or the other depending on `mode` (`checking` | `online` | `demo`). The demo store keeps tasks in `localStorage` under the key `taskflow.demo.tasks`.
- Demo mode: the app calls `/health` on load and every 15 s. A request also switches the app to demo mode when the API is unreachable, meaning `isUnreachable(err)` is true (network error, timeout or 5xx; 4xx responses are shown as errors instead). The loading for each mode is in `loadData()`, a plain function outside the component. It sits there because the `react-hooks` v7 lint rules reject a `useCallback` that calls itself.
- `src/index.css` is plain CSS that uses custom properties, with light and dark themes. There is no UI library.
