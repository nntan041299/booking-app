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
| `MANAGEMENT_PORT` | Port for the monitoring endpoints, different from `8080` | `8081` |
| `MANAGEMENT_ADDRESS` | Network address that port listens on. It has no sign-in, so keep it private | `127.0.0.1` |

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

MANAGEMENT_PORT=8081
MANAGEMENT_ADDRESS=127.0.0.1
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

## Monitoring

Graphs of memory, CPU, threads and the database connection pool.

The API publishes metrics through Spring Boot Actuator, Prometheus collects them every 5 seconds, and Grafana shows them.

### Start

1. Set `MANAGEMENT_PORT=8081` and `MANAGEMENT_ADDRESS=127.0.0.1` for the API, then restart it.
2. Run the script from the repository root:

   ```bash
   scripts/start-monitoring.sh
   ```

3. Open Grafana at `http://localhost:3001` and sign in as `admin`. The dashboards are in the **Booking App** folder:

   - **JVM (Micrometer)**: memory, CPU, threads, garbage collection, requests
   - **Spring Boot JDBC & HikariCP**: database connection pool

To check that Prometheus can read the API, open `http://localhost:9090/targets`. The `booking-service` target should be `UP`.

#### What `scripts/start-monitoring.sh` does

- Checks that Docker is installed and running.
- Starts the Prometheus and Grafana containers from [`booking-service/docker-compose.yml`](booking-service/docker-compose.yml), using the settings in `infra/`.
- Prints the addresses: Prometheus at `http://localhost:9090` and Grafana at `http://localhost:3001`.
- To set the Grafana password on its first start, put `GF_SECURITY_ADMIN_PASSWORD='...'` in front of the command. Without it, Grafana uses its default password (`admin`) and asks you to change it.
- To stop them, run `docker compose stop prometheus grafana` in `booking-service`.

If you use a different `MANAGEMENT_PORT`, change it in [`infra/prometheus/prometheus.yml`](infra/prometheus/prometheus.yml) too.

### Useful metrics

| Metric | Meaning |
|---|---|
| `jvm_memory_used_bytes` | Java memory in use |
| `process_cpu_usage` | CPU used by the API (0 to 1) |
| `hikaricp_connections_active` | Database connections in use |
| `hikaricp_connections_pending` | Requests waiting for a connection. It should stay near 0 |

### Who can read the monitoring data

- The endpoints (`health`, `info`, `metrics`, `prometheus`, `threaddump`) are on `MANAGEMENT_PORT` under `/actuator`, for example `http://localhost:8081/actuator/health`.
- That port has **no sign-in**. With `MANAGEMENT_ADDRESS=127.0.0.1`, only programs on the same machine can reach it, including the Prometheus container with Docker Desktop. Never expose it to the internet.
- The API port (`8080`) does not serve these endpoints.
- Prometheus (`9090`) and Grafana (`3001`) only listen on your own machine.

## Load testing

[`booking.js`](infra/load-tests/booking.js) is a [Grafana k6](https://grafana.com/docs/k6/latest/) test of the booking flow. Each iteration registers a new customer, signs in, picks a random active service, searches its availability from today onwards, books the **nearest free time** and pays for it. If another user takes that time first, it books the next nearest one.

> It creates real users and appointments. Run it only against a local or test environment.

### Run

Create `scripts/.env` first (copy [`scripts/.env.example`](scripts/.env.example) and replace every `<...>` value; git ignores it) and make sure there are services and employees in the database. The script restarts the API for you. Then, from the repository root:

```bash
scripts/start-load-test.sh
```

The load is set in the script. To change it, edit `VUS` (users at the same time) and `DURATION` (for example `"1m"`; empty means one iteration per user) at the top of [`scripts/start-load-test.sh`](scripts/start-load-test.sh). The defaults are 1 user and one iteration.

#### What `scripts/start-load-test.sh` does

- Checks that k6 and Maven are installed (macOS: `brew install k6 maven`) and that `scripts/.env` exists.
- Stops the backend that is listening on port `8080` (set `BACKEND_PORT` for another port).
- Starts a new backend with `mvn spring-boot:run`, loading the variables from `scripts/.env` (the same variables as step 2). Its log is `booking-service/target/backend.log`. The backend keeps running after the test.
- Waits until `BASE_URL/health` answers (up to 180 seconds, set `HEALTH_TIMEOUT` to change it). If the backend stops or is not healthy in time, the script exits and the test does not run.
- Runs [`booking.js`](infra/load-tests/booking.js) with k6, using `BASE_URL` and `PASSWORD` from your environment, or the defaults below.
- Passes its `VUS` and `DURATION` settings, and `PAY`, `SERVICE_ID`, `SEARCH_DAYS` and `MAX_ATTEMPTS` to the test when you set them. Any extra arguments go to `k6 run`.
- Run it on a machine in the same time zone as the API, because booking times have no time zone.

| Variable | Meaning | If not set |
|---|---|---|
| `BASE_URL` | API address | `http://localhost:8080/booking-service/api` |
| `PASSWORD` | Password given to the test customers | `123456789` |
| `PAY` | `false` leaves bookings unpaid; they expire after the payment window and free the time | pays |
| `SERVICE_ID` | Always book this service | random |
| `SEARCH_DAYS` | How many days ahead to search | 14 |
| `MAX_ATTEMPTS` | Tries per iteration when times are already taken | 20 |

### Results

The run fails if any of these limits is missed:

| Measure | Limit |
|---|---|
| `booking_success`: iterations that ended with the booking listed for the customer | more than 95% |
| `http_req_failed`: failed requests (a taken time does not count) | less than 1% |
| `http_req_duration`: request time, 95th percentile | under 800 ms |
| `checks`: passed checks | more than 99% |

k6 also reports `slot_conflicts` (a time was taken by someone else) and `booking_flow_duration` (time for a whole successful flow).

Paid test bookings keep their times busy. A long run can fill the next `SEARCH_DAYS` days, so clean up afterwards.

### Remove the test data

This deletes every user whose email looks like `k6_...@example.com`, and their appointments:

```bash
docker exec booking-db psql -U admin -d booking-db -c "DELETE FROM appointments WHERE customer_id IN (SELECT id FROM users WHERE email LIKE 'k6\_%@example.com'); DELETE FROM users WHERE email LIKE 'k6\_%@example.com';"
```

### Optional: show k6 results in Grafana

1. In `booking-service/docker-compose.yml`, add this to the `prometheus` service, then run `docker compose up -d prometheus` again:

   ```yaml
   command:
     - --config.file=/etc/prometheus/prometheus.yml
     - --storage.tsdb.path=/prometheus
     - --web.enable-remote-write-receiver
   ```

2. Run the test with the output option:

   ```bash
   K6_PROMETHEUS_RW_SERVER_URL=http://localhost:9090/api/v1/write scripts/start-load-test.sh -o experimental-prometheus-rw
   ```

The `k6_...` metrics then appear in Grafana under **Explore**.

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
│   ├── docker-compose.yml      local PostgreSQL, Prometheus, Grafana
│   └── Dockerfile              runs the built jar
├── booking-ui/                 web app
│   ├── src/                    pages, components, services, router
│   ├── public/
│   └── vite.config.js          dev server on port 3000
├── scripts/
│   ├── .env.example            template for scripts/.env
│   ├── start-monitoring.sh     starts Prometheus and Grafana
│   └── start-load-test.sh      runs the k6 load test
└── infra/
    ├── prometheus/             Prometheus settings
    ├── grafana/                Grafana provisioning and dashboards
    └── load-tests/             k6 booking load test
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
