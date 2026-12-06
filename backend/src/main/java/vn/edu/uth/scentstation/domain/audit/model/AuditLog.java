package vn.edu.uth.scentstation.domain.audit.model;

import java.time.Instant;

public record AuditLog(
        Long id,
        Long actorId,
        String actorIdentifier,
        Long brandId,
        String action,
        String targetType,
        Long targetId,
        Long machineId,
        Instant occurredAt,
        String source,
        String severity,
        String beforeValues,
        String afterValues,
        String reason
) {
}
