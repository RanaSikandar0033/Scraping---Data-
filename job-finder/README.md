# Job Finder

Senior / Staff / Principal / Lead software engineering jobs in the United States
(100% remote, MERN / Node / .NET / Python — no security clearance), as a portal and a daily CSV.

## Run

Double-click `start.bat`, or:

    node server.js

Then open http://localhost:4321. Needs Node 18+; nothing to install.

- While it is running it checks for new jobs every minute. How often each source is asked is set in `refreshMinutes` in `config.json` ("Refresh now" asks all of them at once).
- CSV files are written to `output/`: `jobs-latest.csv`, `jobs-YYYY-MM-DD.csv`, `new-jobs-YYYY-MM-DD.csv`.
- One-off fetch without the portal: `node src/run.js`

## Settings (`config.json`)

- `searchQueries` – search terms; `companies` – career boards to watch (Greenhouse / Lever / Ashby slugs).
- `maxYearsRequired` – hide jobs asking for more years than this (default 8).
- `maxAgeDays` – drop postings older than this.
- `apiKeys` – optional:
  - `jsearchRapidApiKey` (rapidapi.com, "JSearch") adds LinkedIn, Indeed, Glassdoor, ZipRecruiter and Dice listings.
  - `adzunaAppId` / `adzunaAppKey` (developer.adzuna.com) adds Adzuna.

Title, stack, location and clearance rules live in `src/filter.js`.
