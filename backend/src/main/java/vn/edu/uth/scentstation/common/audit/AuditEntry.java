package vn.edu.uth.scentstation.common.audit;

import java.util.Map;

/**
 * Shared append-only audit entry contract written by all domain modules
 * and persisted by the Audit module into {@code audit_logs} (V7 schema).
 */
public record AuditEntry(
        Long actorId,
        String actorIdentifier,
        Long brandId,
        String action,
        String targetType,
        Long targetId,
        Long machineId,
        String source,
        String severity,
        Map<String, Object> beforeValues,
        Map<String, Object> afterValues,
        String reason
) {

    public static final String SEVERITY_INFO = "INFO";
    public static final String SEVERITY_WARNING = "WARNING";
    public static final String SEVERITY_CRITICAL = "CRITICAL";

    public AuditEntry {
        if (actorIdentifier == null || actorIdentifier.isBlank()) {
            throw new IllegalArgumentException("actorIdentifier is required");
        }
        if (action == null || action.isBlank()) {
            throw new IllegalArgumentException("action is required");
        }
        if (targetType == null || targetType.isBlank()) {
            throw new IllegalArgumentException("targetType is required");
        }
        if (source == null || source.isBlank()) {
            source = "API";
        }
        if (severity == null || severity.isBlank()) {
            severity = SEVERITY_INFO;
        }
    }
}
