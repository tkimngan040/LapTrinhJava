package vn.edu.uth.scentstation.domain.alert.dto;

import vn.edu.uth.scentstation.domain.alert.entity.Alert;

import java.time.Instant;

public record AlertResponse(
        Long alertId,
        Long brandId,
        Long machineId,
        Long incidentId,
        Long assignedTo,
        String alertType,
        String severity,
        String status,
        String message,
        Instant createdAt,
        Instant acknowledgedAt,
        Instant resolvedAt,
        Long slotId,
        Long bottleId,
        Integer remainingQuantityMl,
        Integer thresholdMl,
        String incidentKey,
        Boolean conditionActive,
        Long acknowledgedBy,
        Long resolvedBy,
        String resolution,
        Long reopenedBy,
        Instant reopenedAt,
        Integer reopenCount,
        Long maintenanceTicketId
) {
    public static AlertResponse from(Alert alert) {
        return new AlertResponse(
                alert.getAlertId(),
                alert.getBrandId(),
                alert.getMachineId(),
                alert.getIncidentId(),
                alert.getAssignedTo(),
                alert.getAlertType(),
                alert.getSeverity(),
                alert.getStatus(),
                alert.getMessage(),
                alert.getCreatedAt(),
                alert.getAcknowledgedAt(),
                alert.getResolvedAt(),
                alert.getSlotId(),
                alert.getBottleId(),
                alert.getRemainingQuantityMl(),
                alert.getThresholdMl(),
                alert.getIncidentKey(),
                alert.getConditionActive(),
                alert.getAcknowledgedBy(),
                alert.getResolvedBy(),
                alert.getResolution(),
                alert.getReopenedBy(),
                alert.getReopenedAt(),
                alert.getReopenCount(),
                alert.getMaintenanceTicketId()
        );
    }
}
