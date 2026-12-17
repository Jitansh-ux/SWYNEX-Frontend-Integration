# TaskFlow — Frontend Integration
**SWYNEX Technologies | Full Stack Development Internship | Task 3**  
**Jitansh Binwal**

TaskFlow is a personal task management application. This repository continues [Task 1 (architecture)](https://github.com/Jitansh-ux/SWYNEX-Project-Architecture) and [Task 2 (backend)](https://github.com/Jitansh-ux/SWYNEX-Backend-API-and-Database) with a React interface connected to the actual Express REST API.

![TaskFlow dashboard with synthetic demo data](docs/dashboard.png)

## Features
- Responsive login, registration and dashboard using custom CSS (rather than Tailwind)
- Create, read, update and delete tasks with status, priority and due dates
- Live dashboard counts, search, status and priority filters
- Loading indicators during session checks, task fetching and mutations
- Error feedback for failed requests and validation, retry for failed task loading, empty states, success feedback and deletion confirmation
- JWT HttpOnly cookie authentication, user-scoped persistent data, bcrypt password hashing

The API client uses relative /api URLs, so the built app and API share one origin. It sends the mutation header and uses the browser session cookie. The backend from Task 2 is included, with a new /api/auth/me endpoint to restore the signed-in user's session on refresh.

## Quick start on Windows (PowerShell)
Install Node.js 24 or newer. Extract the ZIP, open a terminal in the repository, and run:

```powershell
npm ci
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Open .env and replace the JWT_SECRET placeholder with the generated value. Then:

```powershell
npm run build
npm start
```

Open **http://127.0.0.1:3000** and create an account. Your tasks persist in the local SQLite database (data/taskflow.sqlite). No sample credentials are required. No real .env or database is included.

For live development, start the backend with npm start and run npm run dev in a separate terminal; open http://127.0.0.1:5173. Vite proxies /api to the backend.

## MongoDB option
The original MongoDB/Mongoose adapter is included. Start an authorized MongoDB server and set DB_DRIVER=mongodb and MONGODB_URI in .env. Local SQLite mode is used for the tested workflow. MongoDB live verification remains pending.

## Run verification
```powershell
npm test
npm run build
npx playwright install chromium
npm run test:ui
```
The UI tests start a local application server with a temporary SQLite database. They exercise registration, login, create/edit/complete/delete, filters, refresh, persistence and deliberately simulated network failure with retry. The second test uses the real API to seed synthetic tasks and captures the dashboard. Test evidence is in docs/.

## API endpoints
| Method | Endpoint | Usage |
|---|---|---|
| GET | /api/health | API status |
| POST | /api/auth/register | Register account |
| POST | /api/auth/login | Start session |
| GET | /api/auth/me | Restore session |
| POST | /api/auth/logout | Clear cookie |
| GET | /api/tasks | List owned tasks |
| POST | /api/tasks | Create task |
| GET | /api/tasks/:id | Read owned task |
| PATCH | /api/tasks/:id | Update owned task |
| DELETE | /api/tasks/:id | Delete owned task |

Mutation requests require X-TaskFlow-Request: 1; JSON bodies require Content-Type: application/json. The app does not expose CORS to arbitrary origins.

## Structure
- client/src/ — React UI, styles and API client
- src/ — Express API, storage adapters and validators
- test/ — backend integration suite
- ui-test/ — Playwright browser tests
- scripts/ — backend CLI demonstration and browser test server
- docs/ — verification outputs and screenshots

## Scope
This is a local full-stack project, not a deployed public service. Production hosting, token revocation, account recovery and security review remain future work. Keep real secrets and database files out of version control.
