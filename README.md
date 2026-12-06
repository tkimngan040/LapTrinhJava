# ScentStation (`rewrite-main`)

> Multi-brand management platform for automated perfume sampling kiosks.
> Java Programming course project — Ho Chi Minh City University of Transport (UTH).

This `rewrite-main` branch provides a clean, verified foundation across `backend/`, `simulator/`, and `frontend/`, aligned with the canonical Flyway schema (`V1`–`V7`) and OpenAPI contract before building feature Groups 1–5 sequentially.

---

## 1. Prerequisites

- **Java 21** (Temurin / OpenJDK 21)
- **Maven 3.9+**
- **Node.js 20 LTS** (with `npm`)
- **Docker Desktop** (for PostgreSQL 16 and Eclipse Mosquitto 2.0)

Verify your toolchain:

```bash
java -version
mvn -v
node -v
docker --version
```

---

## 2. Environment Configuration

Copy the safe template file if you want to override local defaults:

```bash
cp .env.example .env
```

All services also ship with safe local development defaults in `backend/src/main/resources/application.yml` and `docker-compose.yml`. Never commit real credentials or production secrets.

---

## 3. Start Infrastructure (PostgreSQL 16 & Mosquitto)

Ensure Docker Desktop is running, then start the database and MQTT broker from the repository root:

```bash
docker compose up -d
docker compose ps
```

- PostgreSQL 16: `localhost:5432` (database `scentstation`, user `scent`, password `scent`)
- Eclipse Mosquitto: `localhost:1883`

To stop infrastructure later:

```bash
docker compose down
```

---

## 4. Run & Test Services

### Backend (`backend/`)

```bash
cd backend
mvn spring-boot:run
```

Verify the foundation probes:

```bash
curl http://localhost:8080/actuator/health
curl http://localhost:8080/api/foundation/info
```

Run backend tests:

```bash
cd backend
mvn test
```

### Device Simulator (`simulator/`)

Build and run unit tests:

```bash
cd simulator
mvn test
mvn package
```

Run the packaged simulator against the local Mosquitto broker (using the same `MQTT_COMMAND_SECRET` as the backend):

```bash
java -jar target/simulator.jar
```

### Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` to view the Foundation Status & Group Roadmap page, which probes `/actuator/health` and `/api/foundation/info` live.

Build and lint verification:

```bash
cd frontend
npm run lint
npm run build
```

---

## 5. Development Seed Accounts

Flyway migration `V5__seed.sql` (plus the platform super administrator created by earlier migrations) seeds local development accounts. All seeded development accounts share the password **`Admin@12345`** (development/testing only):

| Email | Role | Brand Scope |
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

---

## 6. Simulation & Scope Disclaimers

- **Local MQTT without TLS:** Local development uses an unencrypted Mosquitto broker (`tcp://localhost:1883`) defined in `mosquitto.conf` and `docker-compose.yml`. Command authenticity is still enforced via HMAC-SHA256 signatures (`MQTT_COMMAND_SECRET`).
- **Java Device Simulator:** The `simulator/` module implements the kiosk device tier in software over the identical MQTT contract used by physical hardware, allowing repeatable testing of normal dispenses and failure/timeout scenarios.
- **Simulated Payments & Refunds (Dev/Test Only):** QR payments (`FAKEPAY`) and refund callbacks are simulated via HMAC-signed webhooks and dev-only simulation endpoints; no real payment gateway or monetary settlement is connected.

---

## 7. Architecture & Baseline Documentation

- [Schema Baseline (`V1`–`V7`)](docs/rewrite-main/schema-baseline.md)
- [Canonical OpenAPI 3.0.3 Contract](docs/rewrite-main/openapi.yaml)
- [Open Questions & Decisions](docs/rewrite-main/open-questions.md)
