package vn.edu.uth.scentstation.domain.alert.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
import vn.edu.uth.scentstation.domain.alert.repository.AlertRepository;
import vn.edu.uth.scentstation.domain.alert.repository.DeviceEventRepository;
import vn.edu.uth.scentstation.domain.alert.repository.IncidentRepository;
import vn.edu.uth.scentstation.domain.alert.repository.NotificationRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.iot.DeviceInboundHandler;
import vn.edu.uth.scentstation.iot.Topics;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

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

    public static final String SEVERITY_INFO = "INFO";
    public static final String SEVERITY_WARNING = "WARNING";
    public static final String SEVERITY_CRITICAL = "CRITICAL";

    private final AlertRepository alertRepository;
    private final DeviceEventRepository deviceEventRepository;
    private final IncidentRepository incidentRepository;
    private final NotificationRepository notificationRepository;
    private final MachineRepository machineRepository;
    private final UserRepository userRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public AlertService(
            AlertRepository alertRepository,
            DeviceEventRepository deviceEventRepository,
            IncidentRepository incidentRepository,
            NotificationRepository notificationRepository,
            MachineRepository machineRepository,
            UserRepository userRepository,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.alertRepository = alertRepository;
        this.deviceEventRepository = deviceEventRepository;
        this.incidentRepository = incidentRepository;
        this.notificationRepository = notificationRepository;
        this.machineRepository = machineRepository;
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
            case TYPE_LEAK, TYPE_DISPENSE_FAILED, TYPE_OFFLINE -> SEVERITY_CRITICAL;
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
