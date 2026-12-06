package vn.edu.uth.scentstation.domain.maintenance.dto;

import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTicket;

import java.time.Instant;

public record TicketResponse(
        Long ticketId,
        Long brandId,
        Long machineId,
        Long alertId,
        Long assignedTo,
        String category,
        String priority,
        String severity,
        String status,
        String title,
        String description,
        String correctiveAction,
        String repairResult,
        Long createdBy,
        Instant createdAt,
        Instant dueAt,
        Instant startedAt,
        Instant repairedAt,
        Long repairedBy,
        Long testCommandId,
        Instant completedAt,
        Instant closedAt,
        Long closedBy,
        String previousOperatingStatus
) {
    public static TicketResponse from(MaintenanceTicket ticket) {
        return new TicketResponse(
                ticket.getTicketId(),
                ticket.getBrandId(),
                ticket.getMachineId(),
                ticket.getAlertId(),
                ticket.getAssignedTo(),
                ticket.getCategory(),
                ticket.getPriority(),
                ticket.getSeverity(),
                ticket.getStatus(),
                ticket.getTitle(),
                ticket.getDescription(),
                ticket.getCorrectiveAction(),
                ticket.getRepairResult(),
                ticket.getCreatedBy(),
                ticket.getCreatedAt(),
                ticket.getDueAt(),
                ticket.getStartedAt(),
                ticket.getRepairedAt(),
                ticket.getRepairedBy(),
                ticket.getTestCommandId(),
                ticket.getCompletedAt(),
                ticket.getClosedAt(),
                ticket.getClosedBy(),
                ticket.getPreviousOperatingStatus()
        );
    }
}
