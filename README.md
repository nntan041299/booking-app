# booking-app

A booking app for a spa. Customers book services, and admins manage services, employees and resources.

- `booking-service`: the API (Spring Boot, Maven, PostgreSQL)
- `booking-ui`: the web app (React, Vite, Tailwind CSS)

## Prerequisites

| Tool | Version / notes |
|---|---|
| Java (JDK) | 25 |
| Maven | 3.9 or newer (the repo has no Maven wrapper) |
| Node.js | 20.19+ or 22.12+ |
| PostgreSQL | 16, installed locally or run with Docker |
| Cloudinary account | Stores uploaded images |
| Google OAuth client | Only needed for "Sign in with Google" |

## 1. Create the database

With Docker (uses [`booking-service/docker-compose.yml`](booking-service/docker-compose.yml)):

```bash
cd booking-service
docker compose up -d
```

This starts PostgreSQL on port `5432` with database `booking-db`, user `admin` and password `admin`.

With your own PostgreSQL, create an empty database and put its details in the `DB_*` variables:

```bash
createdb booking-db
```

You don't need to create tables. Flyway does that when the service starts.

## 2. Set the environment variables

The service has **no default values**, so every variable below must be set. They are used in [`application.yml`](booking-service/src/main/resources/application.yml).

| Name | What it is | Example |
|---|---|---|
| `DB_HOST` | Database host | `localhost` |
| `DB_PORT` | Database port | `5432` |
| `DB_NAME` | Database name | `booking-db` |
| `DB_USERNAME` | Database user | `admin` |
| `DB_PASSWORD` | Database password | `admin` |
| `ALLOWED_ORIGIN` | The one web app address allowed to call the API (CORS) | `http://localhost:3000` |
| `JWT_SECRET` | Key that signs login tokens, at least 32 characters | `<random string>` |
| `JWT_ACCESS_EXPIRATION` | Access token lifetime, in milliseconds | `900000` (15 minutes) |
| `JWT_REFRESH_EXPIRATION` | Refresh token lifetime, in milliseconds | `604800000` (7 days) |
| `TOKEN_BLACKLIST_CLEANUP_INTERVAL_MS` | How often expired logged-out tokens are removed | `3600000` (1 hour) |
| `APPOINTMENT_PAYMENT_EXPIRY_CHECK_INTERVAL_MS` | How often unpaid bookings are checked | `60000` (1 minute) |
| `APPOINTMENT_PAYMENT_WINDOW_MINUTES` | Minutes to pay before a booking expires | `15` |
| `IMAGE_STORAGE_PROVIDER` | Image host. Only `cloudinary` is supported | `cloudinary` |
| `IMAGE_FOLDER_PREFIX` | Folder name prefix for uploaded images | `spa` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name | `<your cloud name>` |
| `CLOUDINARY_API_KEY` | Cloudinary API key | `<your API key>` |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | `<your API secret>` |
| `GOOGLE_OAUTH2_URL` | Google sign-in page | `https://accounts.google.com/o/oauth2/v2/auth` |
| `GOOGLE_OAUTH2_CLIENT_ID` | Google OAuth client ID | `<your client ID>` |
| `GOOGLE_OAUTH2_CLIENT_SECRET` | Google OAuth client secret | `<your client secret>` |
| `GOOGLE_OAUTH2_REDIRECT_URL` | Where Google sends the user back | `http://localhost:3000/google/login/callback` |

If you don't use Google sign-in, keep the placeholder client ID and secret. The variables still have to be set.

Create `booking-service/.env` (git ignores it) and replace every `<...>` value:

```bash
DB_HOST=localhost
DB_PORT=5432
DB_NAME=booking-db
DB_USERNAME=admin
DB_PASSWORD=admin

ALLOWED_ORIGIN=http://localhost:3000

JWT_SECRET='<random-string-at-least-32-characters>'
JWT_ACCESS_EXPIRATION=900000
JWT_REFRESH_EXPIRATION=604800000
TOKEN_BLACKLIST_CLEANUP_INTERVAL_MS=3600000

APPOINTMENT_PAYMENT_EXPIRY_CHECK_INTERVAL_MS=60000
APPOINTMENT_PAYMENT_WINDOW_MINUTES=15

IMAGE_STORAGE_PROVIDER=cloudinary
IMAGE_FOLDER_PREFIX=spa
CLOUDINARY_CLOUD_NAME='<your-cloud-name>'
CLOUDINARY_API_KEY='<your-api-key>'
CLOUDINARY_API_SECRET='<your-api-secret>'

GOOGLE_OAUTH2_URL=https://accounts.google.com/o/oauth2/v2/auth
GOOGLE_OAUTH2_CLIENT_ID='<your-client-id>'
GOOGLE_OAUTH2_CLIENT_SECRET='<your-client-secret>'
GOOGLE_OAUTH2_REDIRECT_URL=http://localhost:3000/google/login/callback
```

You can generate a `JWT_SECRET` with:

```bash
openssl rand -base64 48
```

## 3. Run the API

Spring Boot does not read `.env` by itself, so load it into your shell first:

```bash
cd booking-service
set -a; source .env; set +a
mvn spring-boot:run
```

If you run it from an IDE, add the same variables to the run configuration.

- Base URL: `http://localhost:8080/booking-service/api`
- Flyway applies the database migrations on every start.

Check that it is running:

```bash
curl http://localhost:8080/booking-service/api/health
```

## 4. Run the web app

Create `booking-ui/.env` (git ignores it). Use the server address only, without `/booking-service/api`:

```bash
VITE_BACKEND_SERVER_API=http://localhost:8080
```

Then install and start:

```bash
cd booking-ui
npm install
npm run dev
```

Open `http://localhost:3000`.

Other commands: `npm run build`, `npm run lint`, `npm run format`.

## Test accounts

> **Local development only.** These passwords are public. Change or remove these accounts anywhere else, and never use them on a shared or live server.

| Role | Email (use it to sign in) | Password |
|---|---|---|
| Admin | `admin@gmail.com` | `123123123` |
| Customer | `nntan041299@gmail.com` | `123123123` |

## Project structure

```text
booking-app/
├── booking-service/            API
│   ├── src/main/java/...       auth, security, catalog, employee,
│   │                           resource, appointment, media, common
│   ├── src/main/resources/
│   │   ├── application.yml     configuration
│   │   └── db/migration/       Flyway SQL migrations
│   ├── docker-compose.yml      local PostgreSQL
│   └── Dockerfile              runs the built jar
└── booking-ui/                 web app
    ├── src/                    pages, components, services, router
    ├── public/
    └── vite.config.js          dev server on port 3000
```

## Git workflow

```text
feat/xxxx  ── PR ──>  develop  ── PR (release) ──>  main
```

| Branch | Purpose | Created from | Merges into |
|---|---|---|---|
| `main` | Released code | | |
| `develop` | Finished features waiting for the next release | `main` | `main` |
| `feat/xxxx` | One feature (replace `xxxx` with a short name) | `develop` | `develop` |

Don't commit directly to `main` or `develop`. Changes reach them through pull requests (PRs).

### Create `develop` (once)

If the `develop` branch doesn't exist yet, create it from `main`:

```bash
git switch main
git pull
git switch -c develop
git push -u origin develop
```

### Build a feature

1. Create the feature branch from the latest `develop`:

   ```bash
   git fetch origin
   git switch -c feat/xxxx --no-track origin/develop
   ```

2. Commit your work, then push the branch:

   ```bash
   git push -u origin feat/xxxx
   ```

3. When the feature is complete, create a PR from `feat/xxxx` into `develop`.

### Release

When it's time to release, create a PR from `develop` into `main`.
