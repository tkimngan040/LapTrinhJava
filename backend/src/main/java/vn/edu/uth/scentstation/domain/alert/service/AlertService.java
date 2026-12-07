package vn.edu.uth.scentstation.domain.alert.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.alert.dto.AlertResponse;
import vn.edu.uth.scentstation.domain.alert.dto.IncidentResponse;
import vn.edu.uth.scentstation.domain.alert.dto.NotificationResponse;
import vn.edu.uth.scentstation.domain.alert.entity.Alert;
import vn.edu.uth.scentstation.domain.alert.entity.DeviceEvent;
import vn.edu.uth.scentstation.domain.alert.entity.Incident;
import vn.edu.uth.scentstation.domain.alert.entity.Notification;
import vn.edu.uth.scentstation.domain.alert.entity.TelemetryReading;
import vn.edu.uth.scentstation.domain.alert.repository.AlertRepository;
import vn.edu.uth.scentstation.domain.alert.repository.DeviceEventRepository;
import vn.edu.uth.scentstation.domain.alert.repository.IncidentRepository;
import vn.edu.uth.scentstation.domain.alert.repository.NotificationRepository;
import vn.edu.uth.scentstation.domain.alert.repository.TelemetryReadingRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBottle;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryBottleRepository;
import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTicket;
import vn.edu.uth.scentstation.domain.maintenance.repository.MaintenanceTicketRepository;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.iot.DeviceInboundHandler;
import vn.edu.uth.scentstation.iot.Topics;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Service
public class AlertService implements DeviceInboundHandler {

    private static final Logger log = LoggerFactory.getLogger(AlertService.class);

    public static final String STATUS_OPEN = "OPEN";
    public static final String STATUS_ACKNOWLEDGED = "ACKNOWLEDGED";
    public static final String STATUS_ASSIGNED = "ASSIGNED";
    public static final String STATUS_RESOLVED = "RESOLVED";

    public static final String TYPE_OFFLINE = "OFFLINE";
    public static final String TYPE_LOW_STOCK = "LOW_STOCK";
    public static final String TYPE_DOOR_OPEN = "DOOR_OPEN";
    public static final String TYPE_LEAK = "LEAK";
    public static final String TYPE_DISPENSE_FAILED = "DISPENSE_FAILED";
    public static final String TYPE_INVENTORY_MISMATCH = "INVENTORY_MISMATCH";

    public static final String SEVERITY_INFO = "INFO";
    public static final String SEVERITY_WARNING = "WARNING";
    public static final String SEVERITY_CRITICAL = "CRITICAL";
    private static final BigDecimal SENSOR_MISMATCH_MINIMUM_ML = BigDecimal.TEN;
    private static final BigDecimal SENSOR_MISMATCH_CAPACITY_RATIO = new BigDecimal("0.10");
    private static final Duration ALERT_ESCALATION_DELAY = Duration.ofMinutes(15);

    private final AlertRepository alertRepository;
    private final DeviceEventRepository deviceEventRepository;
    private final IncidentRepository incidentRepository;
    private final NotificationRepository notificationRepository;
    private final MachineRepository machineRepository;
    private final InventoryBottleRepository bottleRepository;
    private final TelemetryReadingRepository telemetryReadingRepository;
    private final MaintenanceTicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public AlertService(
            AlertRepository alertRepository,
            DeviceEventRepository deviceEventRepository,
            IncidentRepository incidentRepository,
            NotificationRepository notificationRepository,
            MachineRepository machineRepository,
            InventoryBottleRepository bottleRepository,
            TelemetryReadingRepository telemetryReadingRepository,
            MaintenanceTicketRepository ticketRepository,
            UserRepository userRepository,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.alertRepository = alertRepository;
        this.deviceEventRepository = deviceEventRepository;
        this.incidentRepository = incidentRepository;
        this.notificationRepository = notificationRepository;
        this.machineRepository = machineRepository;
        this.bottleRepository = bottleRepository;
        this.telemetryReadingRepository = telemetryReadingRepository;
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    @Override
    public String leaf() {
        return Topics.EVENT;
    }

    @Override
    @Transactional
    public void handle(String deviceId, JsonNode payload) {
        if (deviceId == null || deviceId.isBlank() || payload == null) {
            return;
        }
        Optional<Machine> machineOpt = machineRepository.findByDeviceId(deviceId);
        if (machineOpt.isEmpty()) {
            log.warn("Ignoring device event for unknown deviceId={}", deviceId);
            return;
        }
        Machine machine = machineOpt.get();
        Instant now = Instant.now(clock);

        String eventType = textField(payload, "eventType", textField(payload, "type", "DEVICE_EVENT"))
                .toUpperCase(Locale.ROOT);
        String eventRef = textField(payload, "eventReference",
                textField(payload, "eventId",
                        textField(payload, "reference",
                                deviceId + ":" + eventType + ":" + UUID.randomUUID())));

        if (deviceEventRepository.findByEventReference(eventRef).isPresent()) {
            log.debug("Duplicate device event ignored: ref={}", eventRef);
            return;
        }

        Instant occurredAt = parseInstant(payload, "occurredAt",
                parseInstant(payload, "timestamp", now));

        DeviceEvent event = new DeviceEvent();
        event.setBrandId(machine.getBrandId());
        event.setMachineId(machine.getMachineId());
        event.setEventType(eventType);
        event.setEventReference(eventRef);
        event.setEventData(payload.toString());
        event.setOccurredAt(occurredAt);
        event.setReceivedAt(now);
        deviceEventRepository.save(event);

        String mappedAlertType = mapEventTypeToAlertType(eventType);
        if (mappedAlertType == null) {
            return;
        }

        String severity = mapAlertSeverity(mappedAlertType, textField(payload, "severity", null));
        String message = textField(payload, "message",
                "Device " + machine.getDeviceId() + " reported " + eventType);
        String incidentKey = mappedAlertType + ":MACHINE:" + machine.getMachineId();

        Optional<Alert> existingActive = alertRepository.findByIncidentKeyAndStatusNot(incidentKey, STATUS_RESOLVED);
        Alert alert;
        if (existingActive.isPresent()) {
            alert = existingActive.get();
            alert.setSeverity(severity);
            alert.setMessage(message);
            alert.setConditionActive(true);
            alert = alertRepository.save(alert);
        } else {
            alert = new Alert();
            alert.setBrandId(machine.getBrandId());
            alert.setMachineId(machine.getMachineId());
            alert.setAlertType(mappedAlertType);
            alert.setSeverity(severity);
            alert.setStatus(STATUS_OPEN);
            alert.setMessage(message);
            alert.setCreatedAt(now);
            alert.setIncidentKey(incidentKey);
            alert.setConditionActive(true);
            alert.setReopenCount(0);
            alert = alertRepository.save(alert);
        }

        if (requiresMaintenanceTicket(alert)) {
            MaintenanceTicket ticket = ensureCriticalMaintenanceTicket(alert, machine, now);
            alert.setMaintenanceTicketId(ticket.getTicketId());
            alert = alertRepository.save(alert);
        }

        auditWriter.write(new AuditEntry(
                null,
                "device:" + machine.getDeviceId(),
                machine.getBrandId(),
                "ALERT_RAISED_FROM_EVENT",
                "ALERT",
                alert.getAlertId(),
                machine.getMachineId(),
                "MQTT",
                SEVERITY_CRITICAL.equals(severity) ? AuditEntry.SEVERITY_CRITICAL : AuditEntry.SEVERITY_WARNING,
                null,
                Map.of(
                        "alertType", mappedAlertType,
                        "eventType", eventType,
                        "eventReference", eventRef,
                        "severity", severity
                ),
                message
        ));
    }

    @Transactional
    public AlertResponse raiseLowStockAlert(
            Long brandId,
            Long machineId,
            Long slotId,
            Long bottleId,
            int remainingMl,
            int thresholdMl
    ) {
        if (brandId == null || machineId == null || slotId == null) {
            throw ApiException.badRequest("brandId, machineId, and slotId are required for low-stock alerts");
        }
        Instant now = Instant.now(clock);
        String incidentKey = TYPE_LOW_STOCK + ":SLOT:" + slotId;
        String severity = remainingMl <= 0 ? SEVERITY_CRITICAL : SEVERITY_WARNING;
        String message = remainingMl <= 0
                ? "Slot " + slotId + " is empty (0 ml remaining)"
                : "Slot " + slotId + " is running low (" + remainingMl + " ml remaining, threshold " + thresholdMl + " ml)";

        Optional<Alert> existingActive = alertRepository.findByIncidentKeyAndStatusNot(incidentKey, STATUS_RESOLVED);
        Alert alert;
        boolean created;
        if (existingActive.isPresent()) {
            alert = existingActive.get();
            alert.setBottleId(bottleId);
            alert.setRemainingQuantityMl(remainingMl);
            alert.setThresholdMl(thresholdMl);
            alert.setSeverity(severity);
            alert.setMessage(message);
            alert.setConditionActive(true);
            alert = alertRepository.save(alert);
            created = false;
        } else {
            alert = new Alert();
            alert.setBrandId(brandId);
            alert.setMachineId(machineId);
            alert.setSlotId(slotId);
            alert.setBottleId(bottleId);
            alert.setAlertType(TYPE_LOW_STOCK);
            alert.setSeverity(severity);
            alert.setStatus(STATUS_OPEN);
            alert.setMessage(message);
            alert.setRemainingQuantityMl(remainingMl);
            alert.setThresholdMl(thresholdMl);
            alert.setIncidentKey(incidentKey);
            alert.setConditionActive(true);
            alert.setReopenCount(0);
            alert.setCreatedAt(now);
            alert = alertRepository.save(alert);
            created = true;
        }

        if (created) {
            AuthenticatedUser actor = TenantContext.get().orElse(null);
            auditWriter.write(new AuditEntry(
                    actor != null ? actor.userId() : null,
                    actor != null ? actor.email() : "system:inventory",
                    brandId,
                    "LOW_STOCK_ALERT_RAISED",
                    "ALERT",
                    alert.getAlertId(),
                    machineId,
                    actor != null ? "API" : "SYSTEM",
                    SEVERITY_CRITICAL.equals(severity) ? AuditEntry.SEVERITY_CRITICAL : AuditEntry.SEVERITY_WARNING,
                    null,
                    Map.of(
                            "slotId", slotId,
                            "bottleId", bottleId != null ? bottleId : 0L,
                            "remainingQuantityMl", remainingMl,
                            "thresholdMl", thresholdMl,
                            "severity", severity
                    ),
                    message
            ));
        }
        return AlertResponse.from(alert);
    }

    @Transactional
    public void evaluateInventoryMismatch(Long machineId, Long slotId) {
        if (machineId == null || slotId == null) {
            return;
        }

        String incidentKey = TYPE_INVENTORY_MISMATCH + ":SLOT:" + slotId;
        List<TelemetryReading> readings =
                telemetryReadingRepository.findTop2ByMachineIdAndSlotIdOrderByOccurredAtDescReadingIdDesc(
                        machineId, slotId);
        Optional<InventoryBottle> bottleOpt = bottleRepository.findBySlotId(slotId);

        if (readings.size() < 2 || bottleOpt.isEmpty()) {
            clearInventoryMismatchCondition(incidentKey);
            return;
        }

        InventoryBottle bottle = bottleOpt.get();
        if (bottle.getInstalledAt() != null
                && readings.stream().anyMatch(reading -> reading.getOccurredAt() == null
                || reading.getOccurredAt().isBefore(bottle.getInstalledAt()))) {
            clearInventoryMismatchCondition(incidentKey);
            return;
        }
        BigDecimal capacity = bottle.getInitialQuantityMl() != null
                ? BigDecimal.valueOf(bottle.getInitialQuantityMl())
                : null;
        Integer remainingMl = bottle.getRemainingQuantityMl();
        if (capacity == null || capacity.signum() <= 0 || remainingMl == null) {
            clearInventoryMismatchCondition(incidentKey);
            return;
        }

        if (readings.stream().anyMatch(reading -> reading.getEstimatedRemaining() == null
                || reading.getEstimatedRemaining().signum() < 0)) {
            return;
        }

        boolean bothReadingsMismatch = readings.stream()
                .allMatch(reading -> isInventoryMismatch(reading.getEstimatedRemaining(), remainingMl, capacity));
        if (!bothReadingsMismatch) {
            clearInventoryMismatchCondition(incidentKey);
            return;
        }

        BigDecimal latestEstimate = readings.get(0).getEstimatedRemaining();
        BigDecimal difference = latestEstimate.subtract(BigDecimal.valueOf(remainingMl)).abs();
        String message = "Slot " + slotId + " inventory mismatch: system has " + remainingMl
                + " ml, telemetry estimates " + latestEstimate.stripTrailingZeros().toPlainString() + " ml";
        Alert alert = alertRepository.findByIncidentKeyAndStatusNot(incidentKey, STATUS_RESOLVED)
                .orElseGet(() -> {
                    Alert created = new Alert();
                    created.setBrandId(bottle.getBrandId());
                    created.setMachineId(machineId);
                    created.setAlertType(TYPE_INVENTORY_MISMATCH);
                    created.setSeverity(SEVERITY_WARNING);
                    created.setStatus(STATUS_OPEN);
                    created.setCreatedAt(Instant.now(clock));
                    created.setIncidentKey(incidentKey);
                    created.setReopenCount(0);
                    return created;
                });
        Map<String, Object> before = alert.getAlertId() == null ? null : snapshot(alert);
        alert.setSlotId(slotId);
        alert.setBottleId(bottle.getBottleId());
        alert.setRemainingQuantityMl(remainingMl);
        alert.setMessage(message);
        alert.setConditionActive(true);
        Alert saved = alertRepository.save(alert);

        if (before == null) {
            auditWriter.write(new AuditEntry(
                    null,
                    "system:telemetry",
                    bottle.getBrandId(),
                    "INVENTORY_MISMATCH_DETECTED",
                    "ALERT",
                    saved.getAlertId(),
                    machineId,
                    "MQTT",
                    AuditEntry.SEVERITY_WARNING,
                    null,
                    Map.of(
                            "slotId", slotId,
                            "bottleId", bottle.getBottleId(),
                            "remainingQuantityMl", remainingMl,
                            "estimatedRemainingMl", latestEstimate,
                            "differenceMl", difference
                    ),
                    message
            ));
        }
    }

    @Transactional
    public void clearInventoryMismatchCondition(Long slotId) {
        if (slotId == null) {
            return;
        }
        clearInventoryMismatchCondition(TYPE_INVENTORY_MISMATCH + ":SLOT:" + slotId);
    }

    @Scheduled(fixedDelay = 60_000)
    @Transactional
    public void escalateStaleWarnings() {
        Instant cutoff = Instant.now(clock).minus(ALERT_ESCALATION_DELAY);
        List<Alert> staleWarnings = alertRepository
                .findBySeverityAndStatusNotAndConditionActiveTrueAndCreatedAtBefore(
                        SEVERITY_WARNING, STATUS_RESOLVED, cutoff);
        for (Alert alert : staleWarnings) {
            Map<String, Object> before = snapshot(alert);
            alert.setSeverity(SEVERITY_CRITICAL);
            Alert saved = alertRepository.save(alert);
            if (requiresMaintenanceTicket(saved)) {
                Long alertId = saved.getAlertId();
                Machine machine = machineRepository.findById(saved.getMachineId())
                        .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                                "Machine not found for alert " + alertId));
                MaintenanceTicket ticket = ensureCriticalMaintenanceTicket(saved, machine, Instant.now(clock));
                saved.setMaintenanceTicketId(ticket.getTicketId());
                saved = alertRepository.save(saved);
            }
            auditWriter.write(new AuditEntry(
                    null,
                    "system:alert-escalation",
                    saved.getBrandId(),
                    "ALERT_ESCALATED",
                    "ALERT",
                    saved.getAlertId(),
                    saved.getMachineId(),
                    "SCHEDULER",
                    AuditEntry.SEVERITY_CRITICAL,
                    before,
                    snapshot(saved),
                    "Warning alert remained unresolved for at least 15 minutes"
            ));
        }
    }

    private void clearInventoryMismatchCondition(String incidentKey) {
        alertRepository.findByIncidentKeyAndStatusNot(incidentKey, STATUS_RESOLVED).ifPresent(alert -> {
            alert.setConditionActive(false);
            alertRepository.save(alert);
        });
    }

    private static boolean isInventoryMismatch(
            BigDecimal estimate,
            int remainingMl,
            BigDecimal capacity
    ) {
        if (estimate == null || estimate.signum() < 0) {
            return false;
        }
        BigDecimal difference = estimate.subtract(BigDecimal.valueOf(remainingMl)).abs();
        BigDecimal tenPercentCapacity = capacity.multiply(SENSOR_MISMATCH_CAPACITY_RATIO);
        return difference.compareTo(SENSOR_MISMATCH_MINIMUM_ML) > 0
                || difference.compareTo(tenPercentCapacity) > 0;
    }

    @Transactional
    public void clearLowStockCondition(Long slotId) {
        if (slotId == null) {
            return;
        }
        String incidentKey = TYPE_LOW_STOCK + ":SLOT:" + slotId;
        alertRepository.findByIncidentKeyAndStatusNot(incidentKey, STATUS_RESOLVED).ifPresent(alert -> {
            alert.setConditionActive(false);
            alertRepository.save(alert);
        });
    }

    @Transactional(readOnly = true)
    public List<AlertResponse> listAlerts(String status, String severity, String alertType, Long machineId) {
        AuthenticatedUser user = TenantContext.requireUser();
        List<Alert> alerts = user.isPlatformAdmin()
                ? alertRepository.findAllByOrderByCreatedAtDesc()
                : alertRepository.findByBrandIdOrderByCreatedAtDesc(user.brandId());

        return alerts.stream()
                .filter(a -> status == null || status.isBlank() || status.equalsIgnoreCase(a.getStatus()))
                .filter(a -> severity == null || severity.isBlank() || severity.equalsIgnoreCase(a.getSeverity()))
                .filter(a -> alertType == null || alertType.isBlank() || alertType.equalsIgnoreCase(a.getAlertType()))
                .filter(a -> machineId == null || Objects.equals(machineId, a.getMachineId()))
                .map(AlertResponse::from)
                .toList();
    }

    @Transactional
    public AlertResponse acknowledge(Long alertId, String note) {
        AuthenticatedUser user = TenantContext.requireUser();
        Alert alert = loadAlertForTenant(alertId, user);

        if (STATUS_RESOLVED.equals(alert.getStatus())) {
            throw ApiException.conflict("ALERT_ALREADY_RESOLVED", "Cannot acknowledge a resolved alert");
        }

        Map<String, Object> before = snapshot(alert);
        Instant now = Instant.now(clock);
        if (STATUS_OPEN.equals(alert.getStatus())) {
            alert.setStatus(STATUS_ACKNOWLEDGED);
        }
        alert.setAcknowledgedAt(now);
        alert.setAcknowledgedBy(user.userId());
        Alert saved = alertRepository.save(alert);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "ALERT_ACKNOWLEDGED",
                "ALERT",
                saved.getAlertId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                note
        ));
        return AlertResponse.from(saved);
    }

    @Transactional
    public AlertResponse assign(Long alertId, Long assigneeUserId) {
        AuthenticatedUser user = TenantContext.requireUser();
        Alert alert = loadAlertForTenant(alertId, user);

        if (assigneeUserId == null) {
            throw ApiException.badRequest("assignedTo is required");
        }
        if (STATUS_RESOLVED.equals(alert.getStatus())) {
            throw ApiException.conflict("ALERT_ALREADY_RESOLVED", "Cannot assign a resolved alert");
        }

        User assignee = userRepository.findById(assigneeUserId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Assignee user not found: " + assigneeUserId));
        if (!user.isPlatformAdmin() && assignee.getBrandId() != null
                && !Objects.equals(assignee.getBrandId(), alert.getBrandId())) {
            throw ApiException.forbidden("Cannot assign alert to a user outside the brand");
        }

        Map<String, Object> before = snapshot(alert);
        Instant now = Instant.now(clock);
        alert.setAssignedTo(assigneeUserId);
        alert.setStatus(STATUS_ASSIGNED);
        if (alert.getAcknowledgedAt() == null) {
            alert.setAcknowledgedAt(now);
            alert.setAcknowledgedBy(user.userId());
        }
        Alert saved = alertRepository.save(alert);

        if (requiresMaintenanceTicket(saved)) {
            Long savedAlertId = saved.getAlertId();
            Machine machine = machineRepository.findById(saved.getMachineId())
                    .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                            "Machine not found for alert " + savedAlertId));
            MaintenanceTicket ticket = ensureCriticalMaintenanceTicket(saved, machine, now);
            saved.setMaintenanceTicketId(ticket.getTicketId());
            saved = alertRepository.save(saved);
            ticket.setAssignedTo(assigneeUserId);
            if ("OPEN".equals(ticket.getStatus())) {
                ticket.setStatus("ASSIGNED");
            }
            ticketRepository.save(ticket);
        }

        Notification notification = new Notification();
        notification.setBrandId(saved.getBrandId());
        notification.setUserId(assigneeUserId);
        notification.setAlertId(saved.getAlertId());
        notification.setNotificationType("ALERT_ASSIGNED");
        notification.setMessage("Alert #" + saved.getAlertId() + " (" + saved.getAlertType() + ") assigned to you");
        notification.setStatus("UNREAD");
        notification.setCreatedAt(now);
        notificationRepository.save(notification);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "ALERT_ASSIGNED",
                "ALERT",
                saved.getAlertId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                "Assigned to user " + assigneeUserId
        ));
        return AlertResponse.from(saved);
    }

    @Transactional
    public AlertResponse resolve(Long alertId, String resolution) {
        AuthenticatedUser user = TenantContext.requireUser();
        Alert alert = loadAlertForTenant(alertId, user);

        if (STATUS_RESOLVED.equals(alert.getStatus())) {
            throw ApiException.conflict("ALERT_ALREADY_RESOLVED", "Alert is already resolved");
        }
        if (requiresMaintenanceTicket(alert)) {
            MaintenanceTicket ticket = alert.getMaintenanceTicketId() == null
                    ? null
                    : ticketRepository.findById(alert.getMaintenanceTicketId()).orElse(null);
            if (ticket == null || !"CLOSED".equals(ticket.getStatus())) {
                throw ApiException.conflict("MAINTENANCE_TICKET_REQUIRED",
                        "A critical alert can only be resolved after its maintenance ticket is closed");
            }
        }

        Map<String, Object> before = snapshot(alert);
        Instant now = Instant.now(clock);
        alert.setStatus(STATUS_RESOLVED);
        alert.setResolvedAt(now);
        alert.setResolvedBy(user.userId());
        alert.setResolution(resolution != null && !resolution.isBlank() ? resolution.trim() : "Resolved by operator");
        alert.setConditionActive(false);
        Alert saved = alertRepository.save(alert);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "ALERT_RESOLVED",
                "ALERT",
                saved.getAlertId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                saved.getResolution()
        ));
        return AlertResponse.from(saved);
    }

    @Transactional
    public AlertResponse reopen(Long alertId, String reason) {
        AuthenticatedUser user = TenantContext.requireUser();
        Alert alert = loadAlertForTenant(alertId, user);

        if (!STATUS_RESOLVED.equals(alert.getStatus())) {
            throw ApiException.conflict("ALERT_NOT_RESOLVED", "Only resolved alerts can be reopened");
        }

        Optional<Alert> conflictingActive = alertRepository.findByIncidentKeyAndStatusNot(
                alert.getIncidentKey(), STATUS_RESOLVED);
        if (conflictingActive.isPresent() && !Objects.equals(conflictingActive.get().getAlertId(), alert.getAlertId())) {
            throw ApiException.conflict("ACTIVE_ALERT_EXISTS",
                    "Another active alert already exists for incidentKey " + alert.getIncidentKey());
        }

        Map<String, Object> before = snapshot(alert);
        Instant now = Instant.now(clock);
        alert.setStatus(STATUS_OPEN);
        alert.setConditionActive(true);
        alert.setResolvedAt(null);
        alert.setReopenedBy(user.userId());
        alert.setReopenedAt(now);
        alert.setReopenCount((alert.getReopenCount() == null ? 0 : alert.getReopenCount()) + 1);
        Alert saved = alertRepository.save(alert);

        if (requiresMaintenanceTicket(saved)) {
            Long savedAlertId = saved.getAlertId();
            Machine machine = machineRepository.findById(saved.getMachineId())
                    .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                            "Machine not found for alert " + savedAlertId));
            MaintenanceTicket ticket = ensureCriticalMaintenanceTicket(saved, machine, now);
            saved.setMaintenanceTicketId(ticket.getTicketId());
            saved = alertRepository.save(saved);
        }

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "ALERT_REOPENED",
                "ALERT",
                saved.getAlertId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_WARNING,
                before,
                snapshot(saved),
                reason
        ));
        return AlertResponse.from(saved);
    }

    private MaintenanceTicket ensureCriticalMaintenanceTicket(Alert alert, Machine machine, Instant now) {
        if (alert.getMaintenanceTicketId() != null) {
            Optional<MaintenanceTicket> linkedTicket = ticketRepository.findById(alert.getMaintenanceTicketId());
            if (linkedTicket.isPresent() && !"CLOSED".equals(linkedTicket.get().getStatus())) {
                putMachineInMaintenance(machine);
                return linkedTicket.get();
            }
        }

        Optional<MaintenanceTicket> reusableTicket = ticketRepository
                .findByMachineIdAndStatusNot(machine.getMachineId(), "CLOSED").stream()
                .filter(ticket -> "CRITICAL".equals(ticket.getSeverity())
                        || "CRITICAL".equals(ticket.getPriority()))
                .findFirst();
        if (reusableTicket.isPresent()) {
            MaintenanceTicket ticket = reusableTicket.get();
            ticket.setPriority("CRITICAL");
            ticket.setSeverity("CRITICAL");
            ticket.setRepairResult(null);
            ticket.setRepairedAt(null);
            ticket.setRepairedBy(null);
            ticket.setStartedAt(null);
            ticket.setTestCommandId(null);
            ticket.setCompletedAt(null);
            ticket.setStatus(ticket.getAssignedTo() != null ? "ASSIGNED" : "OPEN");
            ticket.setAlertId(alert.getAlertId());
            MaintenanceTicket saved = ticketRepository.save(ticket);
            putMachineInMaintenance(machine);
            return saved;
        }

        MaintenanceTicket ticket = new MaintenanceTicket();
        ticket.setBrandId(alert.getBrandId());
        ticket.setMachineId(machine.getMachineId());
        ticket.setAlertId(alert.getAlertId());
        ticket.setCategory(TYPE_LEAK.equals(alert.getAlertType()) ? "LEAK" : "DISPENSING");
        ticket.setPriority("CRITICAL");
        ticket.setSeverity("CRITICAL");
        ticket.setStatus("OPEN");
        ticket.setTitle(alert.getAlertType().replace('_', ' ') + " on machine " + machine.getSerialNumber());
        ticket.setDescription(alert.getMessage());
        ticket.setCreatedAt(now);
        ticket.setPreviousOperatingStatus(
                machine.getOperatingStatus() != null && !"MAINTENANCE".equals(machine.getOperatingStatus())
                        ? machine.getOperatingStatus()
                        : "ACTIVE"
        );
        MaintenanceTicket saved = ticketRepository.save(ticket);
        putMachineInMaintenance(machine);
        auditWriter.write(new AuditEntry(
                null,
                "system:alert",
                saved.getBrandId(),
                "MAINTENANCE_TICKET_CREATED_FROM_ALERT",
                "MAINTENANCE_TICKET",
                saved.getTicketId(),
                saved.getMachineId(),
                "MQTT",
                AuditEntry.SEVERITY_CRITICAL,
                null,
                Map.of("alertId", alert.getAlertId(), "priority", saved.getPriority()),
                saved.getTitle()
        ));
        return saved;
    }

    private void putMachineInMaintenance(Machine machine) {
        if (!"MAINTENANCE".equals(machine.getOperatingStatus())) {
            machine.setOperatingStatus("MAINTENANCE");
            machineRepository.save(machine);
        }
    }

    private static boolean requiresMaintenanceTicket(Alert alert) {
        return SEVERITY_CRITICAL.equals(alert.getSeverity())
                && (TYPE_LEAK.equals(alert.getAlertType()) || TYPE_DISPENSE_FAILED.equals(alert.getAlertType()));
    }

    @Transactional(readOnly = true)
    public List<IncidentResponse> listIncidents() {
        AuthenticatedUser user = TenantContext.requireUser();
        List<Incident> incidents = user.isPlatformAdmin()
                ? incidentRepository.findAllByOrderByCreatedAtDesc()
                : incidentRepository.findByBrandIdOrderByCreatedAtDesc(user.brandId());
        return incidents.stream().map(IncidentResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> listNotifications() {
        AuthenticatedUser user = TenantContext.requireUser();
        List<Notification> notifications = user.isPlatformAdmin()
                ? notificationRepository.findAllByOrderByCreatedAtDesc()
                : notificationRepository.findByBrandIdOrderByCreatedAtDesc(user.brandId());
        return notifications.stream().map(NotificationResponse::from).toList();
    }

    private Alert loadAlertForTenant(Long alertId, AuthenticatedUser user) {
        Alert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> ApiException.notFound("ALERT_NOT_FOUND", "Alert not found: " + alertId));
        if (!user.isPlatformAdmin() && !Objects.equals(alert.getBrandId(), user.brandId())) {
            throw ApiException.forbidden("Access denied for alert " + alertId);
        }
        return alert;
    }

    private static Map<String, Object> snapshot(Alert alert) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("status", alert.getStatus());
        map.put("severity", alert.getSeverity());
        map.put("assignedTo", alert.getAssignedTo());
        map.put("conditionActive", alert.getConditionActive());
        map.put("reopenCount", alert.getReopenCount());
        return map;
    }

    private static String mapEventTypeToAlertType(String eventType) {
        if (eventType == null) {
            return null;
        }
        return switch (eventType) {
            case "DOOR_OPEN", "DOOR_OPENED", "TAMPER", "CABINET_OPEN" -> TYPE_DOOR_OPEN;
            case "LEAK", "LEAK_DETECTED", "FLUID_LEAK" -> TYPE_LEAK;
            case "DISPENSE_FAILED", "ACTUATOR_FAULT", "ACTUATOR_TIMEOUT", "NOZZLE_FAULT", "HARDWARE_FAULT", "FAULT" ->
                    TYPE_DISPENSE_FAILED;
            case "OFFLINE", "POWER_LOSS", "DISCONNECTED" -> TYPE_OFFLINE;
            case "LOW_STOCK" -> TYPE_LOW_STOCK;
            default -> null;
        };
    }

    private static String mapAlertSeverity(String alertType, String rawSeverity) {
        if (rawSeverity != null && !rawSeverity.isBlank()) {
            String upper = rawSeverity.toUpperCase(Locale.ROOT);
            if (SEVERITY_INFO.equals(upper) || SEVERITY_WARNING.equals(upper) || SEVERITY_CRITICAL.equals(upper)) {
                return upper;
            }
            if ("HIGH".equals(upper)) {
                return SEVERITY_CRITICAL;
            }
            if ("MEDIUM".equals(upper)) {
                return SEVERITY_WARNING;
            }
            if ("LOW".equals(upper)) {
                return SEVERITY_INFO;
            }
        }
        return switch (alertType) {
            case TYPE_LEAK, TYPE_DISPENSE_FAILED -> SEVERITY_CRITICAL;
            case TYPE_OFFLINE -> SEVERITY_WARNING;
            case TYPE_DOOR_OPEN, TYPE_LOW_STOCK -> SEVERITY_WARNING;
            default -> SEVERITY_INFO;
        };
    }

    private static String textField(JsonNode node, String field, String defaultValue) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return defaultValue;
        }
        String text = node.get(field).asText();
        return (text == null || text.isBlank()) ? defaultValue : text.trim();
    }

    private static Instant parseInstant(JsonNode node, String field, Instant fallback) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return fallback;
        }
        JsonNode value = node.get(field);
        try {
            if (value.isNumber()) {
                return Instant.ofEpochMilli(value.asLong());
            }
            String text = value.asText();
            if (text != null && !text.isBlank()) {
                return Instant.parse(text.trim());
            }
        } catch (Exception ignored) {
            return fallback;
        }
        return fallback;
    }
}
