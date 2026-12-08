# Community Library
 
A web app for a community library in which members register, browse the catalog, request books, renew loans, and pay late fees. Additionally, librarians approve requests, record returns, manage books and copies, and suspend members.
 
CMPT 315, Fall 2026, group A4.
 
The final report will be in `docs/F26_CMPT315_FinalReport_A4.pdf`.
 
## Tech stack
 
| Part | Technology |
|---|---|
| Frontend | React 18, React Router 6, Vite |
| Backend | Node.js, Express 5, express-session, bcrypt |
| Database | PostgreSQL |
| External API | Open Library (ISBN lookup and cover images) |

## Folder structure
 
```
client/                 React frontend (Vite)
  src/pages/            Stores member and librarian pages
  src/context/          AuthContext (login) and DataContext (data and actions)
  src/api/http.js       Calls the REST API
  src/utils/            Rules helpers, form validation, and Open Library lookup
server/                 REST API (Express)
  routes/               Routes one file per resource (books, loans, requests, ...)
  services/             Stores business rules (backend) and database queries
  middleware/           Stores login check, role check, and error handler
  db/                   stores schema.sql, seed.js, setup.js
docker-compose.yml      PostgreSQL for local development
docs/                   Final report (PDF)
```

## Requirements
 
- Node.js 22.13 or newer (20.19 also works). Check with `node -v`.
- PostgreSQL 16 or newer through an installation on your computer.
- Internet access is for book covers and the ISBN lookup, our app still works without it.
 
## Setup
 
Run the steps in order and both the server and the client each need their own terminal.

### 1. Start PostgreSQL
 
PostgreSQL should be on on your computer, so open `psql` as a superuser and run:
 
```sql
CREATE USER library WITH PASSWORD 'library';
CREATE DATABASE library OWNER library;
```

Alternatively:

1. Open pgAdmin and connect to your local server.
2. Right-click **Databases** > **Create** > **Database**.
3. Name it `library` and set the Owner to `library`.
4. If the user `library` doesn't exist, right-click **Login/Group Roles** > **Create** > **Login/Group Role**, name it `library`, and give it a password of `library` in the Definition tab.
 
If you choose other names or another password, change `DATABASE_URL` in `server/.env` in step 2.
 
### 2. Start the server
 
```bash
cd server
cp .env.example .env
npm install
npm run db:setup
npm start
```
 
`npm run db:setup` creates all tables and loads the sample data. The server runs at http://localhost:3001. To check it, open http://localhost:3001/api/health in a browser. It should show `{"message":"API is running"}`.
 
### 3. Start the client
 
Open a second terminal in the project root:
 
```bash
cd client
cp .env.example .env
npm install
npm run dev
```
 
Open http://localhost:5173 in your browser. Use `localhost`, not `127.0.0.1`, so the login cookie works.

## Demo logins
 
Members log in at `/` with their email. Librarians log in at `/librarian` with a username.
 
| User | Login | Password | State in the sample data (`seed.js`) |
|---|---|---|---|
| Member Jane Doe | doe123@example.com | password | 3 late loans, owes late fees |
| Member Sam Smith | sam@example.com | password | Suspended |
| Member Will Sonslade | slade@example.com | password | 1 loan, can borrow and renew |
| Member Raven Roth | roth@example.com | password | 1 loan with a pending renewal |
| Librarian John Doe | jdoe | admin | Full librarian access |
 
The sample dates are set from the day you run `npm run db:setup`.
 
## Reset the database
 
Run `npm run db:setup` again inside `server/` and it will delete all tables and load the sample data again. Stop the server first before doing so.

## Settings
 
`server/.env`
 
| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3001` | Port of the API |
| `DATABASE_URL` | `postgres://library:library@localhost:5432/library` | Connection to PostgreSQL |
| `SESSION_SECRET` | `replace-this` | Secret that signs the session cookie. Change it for any real use |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Address of the frontend. Must match the address in the browser |
| `NODE_ENV` | `development` | Use `production` only behind HTTPS |
 
`client/.env`
 
| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3001` | Address of the API |
 
Restart the client after you change `client/.env`.

## Troubleshooting

**Error: `ECONNREFUSED` or `password authentication failed`**
- Ensure your PostgreSQL service is actually running (search "Services" in Windows, look for `postgresql-x64-16` or similar).
- Check your `server/.env` file. Ensure the `DATABASE_URL` matches your local username and password (e.g., `postgres://postgres:YOUR_PASSWORD@localhost:5432/library`).
- If the connection fails, try changing `localhost` to `127.0.0.1` in the `DATABASE_URL`.

**Browser shows a white screen after logging in**
- Check the browser console (F12). If you see `Invalid hook call`, ensure both React and React-DOM are on version 18.3.1 (or matching versions).
- Make sure `NODE_ENV` in `server/.env` is set to `development` so the session cookies are not restricted to HTTPS.