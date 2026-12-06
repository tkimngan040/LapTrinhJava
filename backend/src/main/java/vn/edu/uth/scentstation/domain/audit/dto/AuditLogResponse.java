package vn.edu.uth.scentstation.domain.audit.dto;

import vn.edu.uth.scentstation.domain.audit.model.AuditLog;

import java.time.Instant;

public record AuditLogResponse(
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

    public static AuditLogResponse from(AuditLog log) {
        return new AuditLogResponse(
                log.id(),
                log.actorId(),
                log.actorIdentifier(),
                log.brandId(),
                log.action(),
                log.targetType(),
                log.targetId(),
                log.machineId(),
                log.occurredAt(),
                log.source(),
                log.severity(),
                log.beforeValues(),
                log.afterValues(),
                log.reason()
        );
    }
}
