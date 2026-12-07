# ScentStation

> Multi-brand management platform for automated perfume-sampling kiosks.  
> Java Programming course project — Ho Chi Minh City University of Transport (UTH).

This repository contains the backend, kiosk device simulator, and web frontend. The local database schema is managed by Flyway migrations `V1`–`V7`.

## Run the whole project

Install **Java 21**, **Maven 3.9+**, **Node.js 20 LTS**, and **Docker Desktop**, then start each part in its own terminal. Keep the backend and frontend terminals open while using the app.

### 1. Start PostgreSQL and MQTT

From the repository root, start Docker Desktop and run:

```bash
docker compose up -d
docker compose ps
```

Wait until the `db` service is healthy before starting the backend.

### 2. Start the backend

In a second terminal:

```bash
cd backend
mvn spring-boot:run
```

The API runs at `http://localhost:8080`. On first startup, Flyway creates the database schema.

### 3. Start the frontend

In a third terminal:

```bash
cd frontend
npm install
npm run dev
```

`npm install` is only needed the first time or after frontend dependencies change. Open `http://localhost:3000`.

### Local service addresses

| Service | Address | Local development details |
|---|---|---|
| Web frontend | `http://localhost:3000` | Next.js |
| Backend API | `http://localhost:8080` | Spring Boot |
| PostgreSQL | `localhost:5432` | Database `scentstation`, user `scent`, password `scent` |
| MQTT broker | `localhost:1883` | Eclipse Mosquitto |

To stop the backend and frontend, press `Ctrl+C` in their terminals. To stop the Docker services from the repository root:

```bash
docker compose down
```

This keeps the database volume. Do not use `docker compose down -v` unless you intend to delete local database data.

## Development accounts

Flyway migration `V5__seed.sql` seeds the following local accounts. All share the password **`Admin@12345`** (development/testing only).

| Email | Role | Brand scope |
|---|---|---|
| `admin@scentstation.local` | `PLATFORM_SUPER_ADMIN` | Platform-wide |
| `admin@maisonaroma.local` | `BRAND_ADMIN` | Maison Aroma |
| `ops@maisonaroma.local` | `OPERATIONS_MANAGER` | Maison Aroma |
| `tech@maisonaroma.local` | `TECHNICIAN` | Maison Aroma |
| `stock@maisonaroma.local` | `INVENTORY_STAFF` | Maison Aroma |
| `admin@lumierescents.local` | `BRAND_ADMIN` | Lumiere Scents |
| `ops@lumierescents.local` | `OPERATIONS_MANAGER` | Lumiere Scents |
| `tech@lumierescents.local` | `TECHNICIAN` | Lumiere Scents |
| `stock@lumierescents.local` | `INVENTORY_STAFF` | Lumiere Scents |

## Optional development commands

Run these when needed; they are not required to start the full project.

### Check the running backend

```bash
curl http://localhost:8080/actuator/health
curl http://localhost:8080/api/foundation/info
```

### Run tests and production builds

```bash
cd backend
mvn test
```

```bash
cd simulator
mvn test
mvn package
```

```bash
cd frontend
npm run lint
npm run build
```

### Run the device simulator

Build the simulator first using the commands above. Then, in its own terminal, run it against the local Mosquitto broker:

```bash
cd simulator
java -jar target/simulator.jar --device=KIOSK-001
```

The simulator device ID must match a machine configured in the database. Its command-signing secret must match the backend's `MQTT_COMMAND_SECRET`.

## Configuration and development notes

- Local defaults are defined in `backend/src/main/resources/application.yml` and `docker-compose.yml`. `.env.example` documents the available environment variables; Spring Boot does not load a `.env` file automatically, so set variables in the backend process environment when overriding defaults. Never commit real credentials or production secrets.
- Local MQTT uses unencrypted TCP (`tcp://localhost:1883`). Dispense commands are still authenticated with HMAC-SHA256 signatures using `MQTT_COMMAND_SECRET`.
- The Java simulator implements the kiosk device tier over the same MQTT contract as physical hardware, supporting repeatable normal and failure/timeout scenarios.
- QR payments (`FAKEPAY`) and refund callbacks use simulated webhooks and development-only endpoints. No real payment gateway or monetary settlement is connected.

## Architecture and baseline documentation

- [Schema baseline (`V1`–`V7`)](docs/rewrite-main/schema-baseline.md)
- [Canonical OpenAPI 3.0.3 contract](docs/rewrite-main/openapi.yaml)
- [Open questions and decisions](docs/rewrite-main/open-questions.md)
