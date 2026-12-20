<p align="center">
  <img src="./campus-login.svg" width="480" alt="Smart Campus clock tower and library" />
</p>

# Smart Campus

[Open the live portal](https://smart-campus-management-rouge.vercel.app/login.html) · [Manage students](#manage-students) · [Run locally](#run-locally) · [API guide](#api-guide)

## About

Smart Campus gives students one place to check their next class, see attendance by subject and submit coursework. Administrators use the same portal to manage accounts, record attendance and publish updates. An assignment goes to students in the matching course and semester. A campus announcement reaches everyone.

The portal uses responsive HTML, CSS and JavaScript with light and dark themes. A Node.js and Express API serves the app and stores records in MySQL or TiDB Cloud.

| Area | Students | Administrators |
| --- | --- | --- |
| Accounts | Sign in with email or student ID, update contact details and change a password | Create student accounts, edit enrolment and reset passwords |
| Classes | Check the weekly timetable and attendance by subject | Schedule classes and record attendance |
| Coursework | Submit text responses and track status | Publish assignments, review responses and update status |
| Campus life | Register for events and mark notices as read | Publish events and announcements |
| Overview | Review upcoming work and personal progress | Check campus totals and review the activity log |

## Manage students

Sign in as an administrator and open **Students**. Search by name, ID, email, course or semester. The directory shows up to 100 results at a time.

1. **Add student** opens a form for the name, student ID, email, phone, course and semester. Use the course suggestions to match existing classes. Enter a password twice or select **Generate password**, then choose **Create student**.
2. **Edit details** updates the selected profile. Changing the student ID keeps the same underlying record. Changing the course or semester updates which subjects, attendance totals, assignments and classes appear. Earlier attendance remains in the database.
3. **Reset password** shows the selected student's name and ID. Verify the student’s identity before resetting access. Saving the new password signs that student out on every device. Other accounts stay signed in.
4. **Record attendance** lets you choose a student, one of their subjects, a date and whether they attended. Saving the same student, subject and date updates the existing entry.

**Password handoff.** Share the new password privately with the student. The portal does not email it or display it again after saving. Students can set their own password in **Settings**. Administrators can change theirs from the sidebar.

New and replacement passwords require 8–12 characters, at least one uppercase letter, one lowercase letter, one digit and one special character, with no spaces. Existing passwords continue to work until changed.

## Run locally

Use Node.js 20 or later, npm and MySQL 8. The commands below use PowerShell from the repository root.

### 1. Install dependencies

```powershell
npm ci
Copy-Item .env.example .env
```

Keep an existing `.env` if you already have one.

### 2. Prepare the database

```powershell
Get-Content -Raw schema.sql | mysql -u root -p
Get-Content -Raw seed.sql | mysql -u root -p smart_campus
```

[The schema](schema.sql) creates the `smart_campus` database. [The optional seed](seed.sql) adds example subjects, coursework, classes, events and notices. It creates no login accounts. Use a separate database for local experiments.

Create a dedicated application user in the MySQL console. Replace the password placeholder with a unique database password.

```sql
CREATE USER 'smart_campus_app'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-private-database-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON smart_campus.* TO 'smart_campus_app'@'127.0.0.1';
```

If you are upgrading a database that predates text submissions and the audit log, back it up and apply [the one-time migration](migration-001-submissions-audit.sql). Fresh installations already include these tables.

### 3. Configure the server

Edit `.env` using [the example](.env.example). Generate a session secret locally and paste the output into `SESSION_SECRET`.

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

| Variable | Purpose |
| --- | --- |
| `MYSQL_HOST`, `MYSQL_PORT` | Use `127.0.0.1` and `3306` for the local setup above |
| `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Use `smart_campus` and the application account you created |
| `DATABASE_URL` | Optional TiDB serverless connection URL. Omit this variable for local MySQL. It takes precedence over the MySQL settings |
| `SESSION_SECRET` | Private secret of at least 32 characters for session token hashes |
| `PORT`, `BCRYPT_ROUNDS` | Default to `3000` and `12` |
| `NODE_ENV`, `TRUST_PROXY_HOPS` | Use development mode locally. Configure production HTTPS and the actual trusted proxy count when deploying |
| `CORS_ORIGINS` | Comma-separated, exact frontend origins for a separate frontend server. Same-origin use needs no additional origin |

### 4. Create an administrator and start the server

```powershell
npm run admin:create -- --email admin@example.com --name "Campus Admin"
npm run dev
```

The CLI prompts for a password. Use a private terminal because the input is visible. Open [the local sign-in page](http://localhost:3000/login.html) and use the account you just created. Use `npm start` to run without file watching.

Create your first student in **Students → Add student**. With the provided seed, try **B.Tech Computer Science** and **Semester 6**. You can also create a student from the CLI.

```powershell
npm run student:create -- --email student@example.com --name "Sample Student" --student-number STU-001 --course "B.Tech Computer Science" --semester "Semester 6" --phone "5550101"
```

## Verify the setup

- Open [the local health endpoint](http://localhost:3000/api/health) to check database connectivity.
- Sign in as a student in a separate browser profile. Record attendance as the admin and refresh the student's attendance page. Both accounts should show the same totals for the current course and semester.
- If a class is missing, check the exact course and semester against an active subject. If account creation reports a conflict, search for the email and student ID before trying again.
- Run `npm test` for API, frontend and CLI tests. The automated API tests use a database stub and require no live credentials.

## API guide

Express serves the frontend and API from the same origin. Successful JSON responses use a `data` field. The API returns `400` for invalid input, `401` for missing authentication, `403` for denied access, `404` for missing records and `409` for conflicting account details.

| Endpoint | Access and purpose |
| --- | --- |
| `GET /api/health` | Public database health check |
| `POST /api/auth/login`, `POST /api/auth/logout` | Start or end a session |
| `GET /api/auth/me`, `POST /api/auth/password` | Check the signed-in account or change its password |
| `GET /api/dashboard`, `GET /api/admin/overview` | Student dashboard data and administrator summary |
| `GET /api/admin/students?search=...` | Administrators can search the directory |
| `POST /api/admin/students` | Create a student with `name`, `studentNumber`, `email`, `phone`, `course`, `semester` and `newPassword` |
| `PUT /api/admin/students/:id` | Update all six profile fields using the directory record's numeric `id`. Omit password fields |
| `POST /api/admin/students/:id/password` | Set `newPassword` and revoke that student's sessions |
| `GET /api/admin/subjects`, `GET /api/admin/assignment-submissions`, `GET /api/admin/audit-log` | Load subjects, the review queue or recent admin actions |
| `GET /api/profile`, `PATCH /api/profile` | Students can retrieve their profile and edit their name, email or phone. Course and semester must remain unchanged |
| `GET /api/attendance`, `POST /api/attendance/records` | Students read their own totals. Admins record attendance |
| `/api/assignments`, `/api/timetable`, `/api/events`, `/api/announcements` | Signed-in users read with GET. Administrators publish with POST |
| `POST /api/assignments/:id/submit`, `PUT /api/assignments/:id/status` | Students submit text responses. Admins update status |
| `/api/events/:id/registration`, `/api/announcements/:id/read` | Students register with POST or mark read with PUT. DELETE reverses each action |

### Authentication and data handling

[The authentication router](auth.js) checks credentials with bcrypt. A successful login issues a random session token in an HTTP-only, SameSite=Lax cookie with a seven-day lifetime. The server stores an HMAC of the token and looks up the active account on authenticated requests. Production cookies also require HTTPS.

[The admin router](admin.js) checks the administrator role on every endpoint. [Account writes](account-persistence.js) use database transactions. [The activity log](app.js) records successful admin changes with the actor, method, path, status and time. It excludes request bodies and query strings.

## Deploy with Vercel and TiDB

1. Prepare a MySQL-compatible TiDB database using [schema.sql](schema.sql). Load sample data only for a demo.
2. Configure `DATABASE_URL` for the TiDB serverless driver, a private `SESSION_SECRET` and `NODE_ENV=production` in the deployment environment. Keep secrets out of Git and browser code.
3. Deploy the repository using [vercel.json](vercel.json). Check `/api/health` and sign in with an administrator account created against the intended database.

## Code map

| Files | Responsibility |
| --- | --- |
| [js/app.js](js/app.js), [js/admin.js](js/admin.js) | Shared navigation, student pages and admin tools |
| [style.css](style.css), [js/flow-field.js](js/flow-field.js) | Themes, responsive layout and motion |
| [app.js](app.js), [auth.js](auth.js), [admin.js](admin.js) | Express middleware, authentication and admin endpoints |
| [account-schema.js](account-schema.js), [password-policy.js](password-policy.js) | Shared account and password validation |
| [config.js](config.js), [db.js](db.js) | Environment validation and MySQL or TiDB connections |

Motion by [AnimatedWebs](https://animatedwebs.com/templates/threeui-flow-field?ref=credit).
