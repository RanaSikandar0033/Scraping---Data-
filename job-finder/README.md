# Job Finder

Remote United States jobs for senior, staff, principal and lead software engineers (MERN, Node, .NET, Python).
Postings that ask for a security clearance are left out. One card per company, CSV export, checked every minute.

## Run it

Double-click `start.bat`. The first start installs the packages and builds the page (about a minute, needs internet).
After that it opens http://localhost:4321 and keeps checking for new jobs while the window is open.

From a terminal instead:

```
npm run setup     (first time only)
npm start
```

Needs Node.js 22.13 or newer.

## How it is built

| Folder      | What it is                                                                                   |
|-------------|----------------------------------------------------------------------------------------------|
| `frontend/` | React page (Vite). `src/App.jsx`, `src/components/`, `src/api.js` (calls to the backend).      |
| `backend/`  | Express API and the every-minute scheduler. `server.js`, `src/sources.js`, `src/filter.js`.   |
| `database/` | SQLite. `schema.sql` is the table layout; `jobs.db` is created on first start.                |
| `output/`   | Daily CSV files (`jobs-latest.csv`, `jobs-YYYY-MM-DD.csv`, `new-jobs-YYYY-MM-DD.csv`).        |

The backend serves the built frontend, so everything runs on one address.

### API

| Method | Path              | Does                                                  |
|--------|-------------------|-------------------------------------------------------|
| GET    | `/api/jobs`       | All jobs, source status, refresh progress             |
| POST   | `/api/refresh`    | Check every source now                                |
| POST   | `/api/jobs/state` | `{ id, saved?, applied? }` marks a job                |
| POST   | `/api/keys`       | `{ name, value }` saves an API key in the database    |
| GET    | `/api/jobs.csv`   | Every stored job as CSV                               |

### Database tables

- `jobs`: one row per job, with `saved` and `applied` flags.
- `sources`: last check, status and counts per job source.
- `settings`: API keys saved from the page, last run times.

## Settings

`backend/config.json`: how often each source is checked, search queries, company career boards, maximum job age (21 days)
and maximum years of experience asked (8).

API keys are not in any file you commit. Paste the Apify token in the box at the top of the page; it is stored in
`database/jobs.db`, which Git ignores.

## Working on the code

```
npm run dev:backend      API on http://localhost:4321
npm run dev:frontend     page with live reload on http://localhost:5173
npm run build            rebuild the page the backend serves
npm run refresh          one refresh from the command line
```

## Sources

Company career pages (Greenhouse, Lever, Ashby), Himalayas, Remotive, Remote OK, Jobicy, We Work Remotely, Working Nomads.
LinkedIn jobs arrive only after an Apify token is saved. LinkedIn, hiring.cafe and ZipRecruiter block direct reading.
