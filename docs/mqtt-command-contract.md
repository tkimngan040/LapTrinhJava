# MQTT Device Contract

- **Owner:** Nguyễn Duy Long (Group 2 — `SCENT-101`, task `L9.4` / `SCENT-113`)
- **Branch:** `rewrite-main`
- **Primary consumer:** Group 3 (Kim Ngân) — needed before `N8.2`, the signed
  spray command. Group 4 (Trà My) consumes `telemetry` and `event`.
- **Code of record:** `backend/src/main/java/vn/edu/uth/scentstation/iot/`

Every field name and topic below is taken from the code, not from a plan. Where
this file and the code disagree, the code wins and this file is a bug.

---

## 1. Topics

Six topics, one leaf each, under a per-device prefix
(`Topics.java`, `PREFIX = "scentstation/kiosk/"`):

    scentstation/kiosk/{deviceId}/heartbeat     device  -> backend
    scentstation/kiosk/{deviceId}/telemetry     device  -> backend
    scentstation/kiosk/{deviceId}/event         device  -> backend
    scentstation/kiosk/{deviceId}/command       backend -> device
    scentstation/kiosk/{deviceId}/ack           device  -> backend
    scentstation/kiosk/{deviceId}/result        device  -> backend

Never type these strings anywhere else. Build them with
`Topics.forDevice(deviceId, Topics.COMMAND)`, and read the device id back out
of an inbound topic with `Topics.deviceIdOf(topic)`.

**QoS 1 in both directions** — `MqttGateway` publishes with `setQos(1)`
(line 95) and subscribes with `subscribe(filter, 1)` (line 193). QoS 1 means
*at least once*, so **a device may receive the same command twice**. That is
not a fault to be fixed in the broker; it is the reason `idempotencyKey`
exists. See section 4.

`MqttGateway` subscribes to `scentstation/kiosk/+/<leaf>` for every inbound
leaf and dispatches each parsed message to every Spring bean implementing
`DeviceInboundHandler` whose `leaf()` matches. To consume a leaf, implement
that interface — do not open a second MQTT connection.

### Why `ack` and `result` are two topics

This is the design question most likely to be asked, so it is written down.

An acknowledgement proves the device **received and accepted** the command. It
does not prove the spray happened. If the two were a single message, the
backend would have to guess whenever the link dropped in between — and a guess
is sometimes "charged the customer and did not spray" and sometimes "sprayed
twice".

Keeping them apart lets the backend distinguish three outcomes: **succeeded**,
**failed**, and **not known**. The third is the `UNCERTAIN` order state
(NFR4.5), and it is deliberately not resolvable by the machine: it leaves only
through human review, which is Group 5's queue.

---

## 2. `command` — backend to device

Built in `DispenseService` lines 381–392. Nine fields, and the signature is
over the other eight.

```json
{
  "commandReference": "CMD-2026-0001",
  "idempotencyKey":   "ord-5567-attempt-1",
  "deviceId":         "KIOSK-001",
  "slotNumber":       3,
  "doseMl":           1,
  "sprayDurationMs":  1000,
  "purpose":          "ORDER",
  "expiresAt":        "2026-12-06T10:05:00Z",
  "signature":        "9f2c...hex"
}
```

| Field | Type | Notes |
|---|---|---|
| `commandReference` | string | Business identifier of the command row. |
| `idempotencyKey` | string | The de-duplication key. See section 4. |
| `deviceId` | string | Repeated inside the payload on purpose — the topic is not signed, so without this a command could be replayed onto another machine. |
| `slotNumber` | integer | Slot position on the machine, not `slot_id`. |
| `doseMl` | integer | `DispenseCommand.doseMl`, `Integer`, default 1. |
| `sprayDurationMs` | integer | `DispenseCommand.sprayDurationMs`, `Integer`, default 1000. |
| `purpose` | string | `ORDER` for a paying customer, `DIAGNOSTIC` for a technician test. A diagnostic spray must not be billed and must not deduct stock against an order. |
| `expiresAt` | string | ISO-8601 UTC. A device receiving this after `expiresAt` must refuse it. |
| `signature` | string | Lower-case hex HMAC-SHA256. |

---

## 3. Signing — get this exactly right or every command is refused

`CommandSigner` (HMAC-SHA256, NFR2.6 / BR7) over the output of `CanonicalJson`.

1. Copy the payload and **remove** the `signature` field.
2. Serialise with `CanonicalJson.write(...)`: a flat JSON object, **keys sorted
   alphabetically**, no whitespace at all.
3. HMAC-SHA256 that byte string with the shared secret
   (`app.mqtt.command-secret`).
4. Hex-encode lower case, and put it in `signature`.

Verification is the same computation compared with `MessageDigest.isEqual`,
which is constant-time. A plain `equals` would leak, through how long it takes,
how many leading characters were right — enough to recover a signature one
character at a time. Do not "simplify" it.

A device that cannot reproduce the signature **must refuse the command and
must not actuate** (Report 2.9.3 step 8).

### CanonicalJson accepts five value types, and a decimal is not one of them

`CanonicalJson.appendValue` accepts **String, Boolean, `Integer` / `Long` /
`Short` / `Byte`, and null**. Anything else throws
`IllegalArgumentException: Unsupported value type in a signed payload`.

**`BigDecimal` and `Double` throw.** The class Javadoc says "decimal" is
accepted; the code does not implement it. The code is what runs — treat the
Javadoc line as wrong and do not put a money amount or a fractional dose in a
signed payload. If a future command needs 0.5 ml, send `doseMl` in tenths as an
integer rather than teaching `CanonicalJson` about decimals, because any change
there must be mirrored in the simulator copy or every signature breaks.

`CanonicalJson` and `CommandSigner` exist **twice** — once under
`backend/src/main/java/.../iot/` and once under
`simulator/src/main/java/.../simulator/`. The two copies must stay byte
identical. Changing one alone makes every command fail verification, and the
symptom (all commands refused) points nowhere near the cause.

Debugging a signature mismatch: `CommandSigner.canonicalForm(payload)` returns
the exact string being signed. Compare both sides' output before suspecting the
secret.

---

## 4. Idempotency — one payment, one spray

The rule is FR4.2 / BR7: a successful payment produces **exactly one** spray.
QoS 1 can deliver a command twice and the network can drop a reply, so the
guarantee cannot come from the transport. It comes from `idempotencyKey`.

- The backend issues **one active command per order**. A retry reuses the same
  `idempotencyKey`.
- The device must keep the keys it has already actuated and, on seeing a key
  again, **re-send the previous `ack` and `result` without spraying again**.
- The backend correlates `ack` and `result` back to the command by
  `idempotencyKey`, not by topic or arrival order.
- `DispenseCommand.inventoryApplied` guards the stock side, so a replayed
  `result` cannot deduct stock twice.

A device that sprays on a duplicate key breaks the single most important
business rule in the project. Test for it; `OrderServiceTest` covers the
backend half.

---

## 5. `ack` — device to backend

Backend reads `payload.path("accepted").asBoolean(false)`
(`DispenseService:243`). Note the default: **a missing or unparseable
`accepted` counts as not accepted.**

```json
{
  "deviceId":       "KIOSK-001",
  "idempotencyKey": "ord-5567-attempt-1",
  "accepted":       true,
  "reason":         null,
  "at":             "2026-12-06T10:00:02Z"
}
```

`accepted: false` with a `reason` is the correct, safe answer whenever the
device refuses — bad signature, expired command, door open, slot empty,
maintenance mode, or a duplicate key it has already actuated. Refusing
explicitly is always better than silence, because silence becomes `UNCERTAIN`
and lands in a human's queue.

## 6. `result` — device to backend

Backend reads `payload.path("success").asBoolean(false)`
(`DispenseService:287`). Same defaulting rule.

```json
{
  "deviceId":       "KIOSK-001",
  "idempotencyKey": "ord-5567-attempt-1",
  "success":        true,
  "resultCode":     "OK",
  "reason":         null,
  "at":             "2026-12-06T10:00:05Z"
}
```

`ack` says the device took the job. `result` says what happened. Both are
required; neither substitutes for the other.

## 7. `heartbeat` — device to backend

```json
{ "deviceId": "KIOSK-001", "firmwareVersion": "sim-0.1.0", "at": "2026-12-06T10:00:00Z" }
```

`HeartbeatListener` does not touch the database itself: it delegates to
`MachineService.recordHeartbeat(deviceId)` (line 257), which looks the machine
up by `device_id`, sets `connectivity_status = "ONLINE"` and
`last_seen_at = now`, and returns false for an unknown device. The column is
**`last_seen_at`**, not `last_heartbeat_at` — that mistake has cost time
before.

Going offline is the mirror of this and is a scheduled sweep, not a message:
`MachineService.markStaleMachinesOffline()` moves machines whose
`last_seen_at` is older than `app.mqtt.heartbeat-timeout-seconds` from
`ONLINE`/`UNSTABLE` to `OFFLINE`. A machine therefore goes offline on a timer,
never on a "goodbye" message, which is the only design that survives a device
losing power.

A malformed payload is logged and dropped, never allowed to throw out of the
MQTT callback: an exception there kills the subscription for every device.

## 8. `telemetry` — device to backend

```json
{
  "deviceId":          "KIOSK-001",
  "doorOpen":          false,
  "maintenanceMode":   false,
  "criticalError":     false,
  "slot1RemainingMl":  100,
  "slot2RemainingMl":  100
}
```

Per-slot keys are `slot<N>RemainingMl`, one per configured slot. Group 4
consumes these for low-stock and abnormal-consumption detection; Group 2 does
not interpret them beyond storing the reading.

## 9. `event` — device to backend

Discrete occurrences — a door opening, a sensor fault. Shape is
`{ deviceId, eventType, eventReference, eventData, at }`, persisted to
`device_events`. `AlertService` maps `eventType` to an alert type; adding a new
`eventType` means adding a case there, which is Group 4's file.

---

## 10. Running the simulator against a real broker

```bash
docker compose up -d mosquitto
cd simulator && mvn -o -q exec:java \
  -Dexec.args="--device=KIOSK-001 --broker=tcp://localhost:1883 \
               --secret=dev-only-command-signing-secret --slots=4 --volume=100"
```

**Pass `--secret` explicitly. The two default values do not match.**

    backend   application.yml:65   dev-only-command-signing-secret
    simulator KioskSimulator:75    dev-command-signing-secret

Start both on their defaults and every command fails signature verification,
every order ends `UNCERTAIN`, and nothing in the log says "wrong secret" — the
device simply refuses. This is tracked as open issue C below. Until it is
fixed, always pass the backend's value on the command line.

`SafetyInterlock` in the simulator models door, stock and maintenance state;
`FaultInjector` forces refusals and silent drops. Use it to produce an
`UNCERTAIN` order on purpose rather than waiting for one.

---

## 11. What Group 3 has to do

1. Build the payload with the nine fields in section 2 — integers as integers.
2. Sign with `CommandSigner`, never by hand.
3. Publish through `DeviceCommandPublisher.publishCommand(deviceId, signedPayload)`.
   It is an interface so the service can be unit tested without a broker.
4. Reuse one `idempotencyKey` per order across retries.
5. Correlate `ack` and `result` by `idempotencyKey`; treat absent as negative.
6. Leave an order `UNCERTAIN` when `result` never arrives. Do not re-send on a
   timeout, and do not resolve it automatically.


---

## 12. Open issue C — the two default secrets differ

`application.yml:65` defaults `app.mqtt.command-secret` to
`dev-only-command-signing-secret`. `KioskSimulator:75` defaults its `--secret`
option to `dev-command-signing-secret`. They are not the same string, so a
developer who starts both without arguments sees every dispense fail and every
order land in `UNCERTAIN`.

It is a one-word fix, but it has to be the same word on both sides, and both
files belong to Group 2.

- **Option 1 (preferred)** — change `KioskSimulator:75` to
  `dev-only-command-signing-secret`. One string literal, no backend change, no
  effect on anything deployed.
- **Option 2** — change `application.yml:65` to `dev-command-signing-secret`.
  Also one line, but it changes a backend default, so anyone with
  `MQTT_COMMAND_SECRET` already exported sees no difference while a fresh
  checkout behaves differently from the last one.

Either way, add an assertion to `CommandSignerTest` that signs a payload with
the backend default and verifies it with the simulator's default, so the two
cannot drift apart again silently.
