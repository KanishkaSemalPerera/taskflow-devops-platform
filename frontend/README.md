# taskflow-ui

React + Vite front end for `taskflow-api`.

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # Vitest + Testing Library (jsdom)
npm run lint
npm run build     # outputs dist/
npm run preview
```

The API base URL is set at build time with `VITE_API_URL` (default `http://localhost:8080`); see `.env.example`.

If the API can't be reached, the app switches to **Demo mode** and keeps tasks in `localStorage`, so a static
deployment still works. It checks the API's `/health` every 15 s and switches back when it's reachable.

## Structure

```
src/
  api/          client.js (fetch + timeout + latency samples), demoStore.js (localStorage)
  hooks/        useApiStatus, useTasks (optimistic updates + undo), useTheme, useToasts, useShortcuts, useNow
  components/   one component per file
  lib/          pure helpers (filtering, relative time, version formatting)
  styles/       tokens.css (colours, spacing, radii), base.css, components.css
  __tests__/    Vitest specs and a fake in-memory API
```

Keyboard shortcuts: `n` new task, `/` search, `?` help.
