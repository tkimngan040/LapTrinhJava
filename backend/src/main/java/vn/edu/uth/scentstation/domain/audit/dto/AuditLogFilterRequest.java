package vn.edu.uth.scentstation.domain.audit.dto;

import java.time.Instant;

public record AuditLogFilterRequest(
        Long brandId,
        String action,
        String targetType,
        Long targetId,
        Long machineId,
        Long actorId,
        Instant from,
        Instant to,
        Integer limit
) {
}
