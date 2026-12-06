package vn.edu.uth.scentstation.domain.alert.dto;

import vn.edu.uth.scentstation.domain.alert.entity.Incident;

import java.time.Instant;

public record IncidentResponse(
        Long incidentId,
        Long brandId,
        Long orderId,
        Long machineId,
        Long assignedUserId,
        String incidentType,
        String severity,
        String status,
        String description,
        Instant createdAt,
        Instant resolvedAt
) {
    public static IncidentResponse from(Incident incident) {
        return new IncidentResponse(
                incident.getIncidentId(),
                incident.getBrandId(),
                incident.getOrderId(),
                incident.getMachineId(),
                incident.getAssignedUserId(),
                incident.getIncidentType(),
                incident.getSeverity(),
                incident.getStatus(),
                incident.getDescription(),
                incident.getCreatedAt(),
                incident.getResolvedAt()
        );
    }
}
