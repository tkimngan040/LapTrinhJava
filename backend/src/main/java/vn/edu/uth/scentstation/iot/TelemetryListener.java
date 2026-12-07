package vn.edu.uth.scentstation.iot;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import vn.edu.uth.scentstation.domain.alert.service.AlertService;
import vn.edu.uth.scentstation.domain.alert.entity.TelemetryReading;
import vn.edu.uth.scentstation.domain.alert.repository.TelemetryReadingRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Component
public class TelemetryListener implements DeviceInboundHandler {

    private static final Logger log = LoggerFactory.getLogger(TelemetryListener.class);

    private final MachineRepository machineRepository;
    private final MachineSlotRepository machineSlotRepository;
    private final TelemetryReadingRepository telemetryReadingRepository;
    private final AlertService alertService;
    private final Clock clock;

    public TelemetryListener(
            MachineRepository machineRepository,
            MachineSlotRepository machineSlotRepository,
            TelemetryReadingRepository telemetryReadingRepository,
            AlertService alertService,
            Clock clock
    ) {
        this.machineRepository = machineRepository;
        this.machineSlotRepository = machineSlotRepository;
        this.telemetryReadingRepository = telemetryReadingRepository;
        this.alertService = alertService;
        this.clock = clock;
    }

    @Override
    public String leaf() {
        return Topics.TELEMETRY;
    }

    @Override
    public void handle(String deviceId, JsonNode payload) {
        if (deviceId == null || deviceId.isBlank() || payload == null || !payload.isObject()) {
            log.warn("Ignoring malformed telemetry message for deviceId={}", deviceId);
            return;
        }
        try {
            Optional<Machine> machineOpt = machineRepository.findByDeviceId(deviceId.trim());
            if (machineOpt.isEmpty()) {
                log.debug("Ignoring telemetry for unknown deviceId={}", deviceId);
                return;
            }
            Machine machine = machineOpt.get();
            Instant now = Instant.now(clock);
            Instant occurredAt = parseInstant(payload, now, "occurredAt", "occurred_at", "timestamp");

            String readingReference = parseText(payload, 255, "readingReference", "reading_reference", "messageId", "message_id");
            if (readingReference == null) {
                readingReference = deviceId.trim() + "-" + occurredAt.toEpochMilli() + "-" + UUID.randomUUID();
            }

            if (telemetryReadingRepository.findByMachineIdAndReadingReference(machine.getMachineId(), readingReference).isPresent()) {
                log.debug("Skipping duplicate telemetry readingReference={} for machineId={}", readingReference, machine.getMachineId());
                return;
            }

            Long slotId = resolveSlotId(machine.getMachineId(), payload);

            TelemetryReading reading = new TelemetryReading();
            reading.setBrandId(machine.getBrandId());
            reading.setMachineId(machine.getMachineId());
            reading.setSlotId(slotId);
            reading.setReadingReference(readingReference);
            reading.setWeightG(parseDecimal(payload, "weightG", "weight_g"));
            reading.setEstimatedRemaining(parseDecimal(payload, "estimatedRemaining", "estimated_remaining"));
            reading.setDoorOpen(parseBoolean(payload, "doorOpen", "door_open"));
            reading.setLeakDetected(parseBoolean(payload, "leakDetected", "leak_detected"));
            reading.setActuatorState(parseText(payload, 50, "actuatorState", "actuator_state"));
            reading.setPowerStatus(parseText(payload, 50, "powerStatus", "power_status"));
            reading.setOccurredAt(occurredAt);
            reading.setReceivedAt(now);

            telemetryReadingRepository.save(reading);
            if (slotId != null) {
                alertService.evaluateInventoryMismatch(machine.getMachineId(), slotId);
            }
        } catch (Exception ex) {
            log.warn("Failed to persist telemetry for deviceId={}: {}", deviceId, ex.getMessage());
        }
    }

    private Long resolveSlotId(Long machineId, JsonNode payload) {
        Long explicitSlotId = parseLong(payload, "slotId", "slot_id");
        if (explicitSlotId != null) {
            return explicitSlotId;
        }
        Integer slotNumber = parseInt(payload, "slotNumber", "slot_number");
        if (slotNumber != null) {
            return machineSlotRepository.findByMachineIdAndSlotNumber(machineId, slotNumber)
                    .map(MachineSlot::getSlotId)
                    .orElse(null);
        }
        return null;
    }

    private JsonNode firstPresent(JsonNode payload, String... keys) {
        for (String key : keys) {
            JsonNode node = payload.get(key);
            if (node != null && !node.isNull()) {
                return node;
            }
        }
        return null;
    }

    private String parseText(JsonNode payload, int maxLength, String... keys) {
        JsonNode node = firstPresent(payload, keys);
        if (node == null) {
            return null;
        }
        String text = node.asText("").trim();
        if (text.isEmpty()) {
            return null;
        }
        return text.length() > maxLength ? text.substring(0, maxLength) : text;
    }

    private BigDecimal parseDecimal(JsonNode payload, String... keys) {
        JsonNode node = firstPresent(payload, keys);
        if (node == null) {
            return null;
        }
        try {
            if (node.isNumber()) {
                return node.decimalValue();
            }
            if (node.isTextual() && !node.asText().isBlank()) {
                return new BigDecimal(node.asText().trim());
            }
        } catch (NumberFormatException ignored) {
            return null;
        }
        return null;
    }

    private Boolean parseBoolean(JsonNode payload, String... keys) {
        JsonNode node = firstPresent(payload, keys);
        if (node == null) {
            return null;
        }
        if (node.isBoolean()) {
            return node.booleanValue();
        }
        if (node.isTextual()) {
            String value = node.asText().trim();
            if ("true".equalsIgnoreCase(value)) {
                return Boolean.TRUE;
            }
            if ("false".equalsIgnoreCase(value)) {
                return Boolean.FALSE;
            }
        }
        return null;
    }

    private Long parseLong(JsonNode payload, String... keys) {
        JsonNode node = firstPresent(payload, keys);
        if (node == null) {
            return null;
        }
        if (node.canConvertToLong()) {
            return node.longValue();
        }
        if (node.isTextual()) {
            try {
                return Long.parseLong(node.asText().trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private Integer parseInt(JsonNode payload, String... keys) {
        JsonNode node = firstPresent(payload, keys);
        if (node == null) {
            return null;
        }
        if (node.canConvertToInt()) {
            return node.intValue();
        }
        if (node.isTextual()) {
            try {
                return Integer.parseInt(node.asText().trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private Instant parseInstant(JsonNode payload, Instant fallback, String... keys) {
        JsonNode node = firstPresent(payload, keys);
        if (node == null) {
            return fallback;
        }
        try {
            if (node.isNumber()) {
                long epoch = node.longValue();
                return epoch > 10_000_000_000L ? Instant.ofEpochMilli(epoch) : Instant.ofEpochSecond(epoch);
            }
            if (node.isTextual() && !node.asText().isBlank()) {
                return Instant.parse(node.asText().trim());
            }
        } catch (Exception ignored) {
            return fallback;
        }
        return fallback;
    }
}
