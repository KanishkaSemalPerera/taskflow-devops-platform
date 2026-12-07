# taskflow-ui

React + Vite front end for `taskflow-api`.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # outputs dist/
npm run preview
npm run lint
```

The API base URL is set at build time with `VITE_API_URL` (default `http://localhost:8080`); see `.env.example`.

If the API can't be reached, the app switches to **Demo mode** and keeps tasks in `localStorage`, so a static
deployment still works. It checks the API's `/health` every 15 s and switches back when it's reachable.
