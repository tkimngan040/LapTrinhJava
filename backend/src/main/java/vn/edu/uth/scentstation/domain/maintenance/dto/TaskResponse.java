package vn.edu.uth.scentstation.domain.maintenance.dto;

import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTask;

import java.time.Instant;

public record TaskResponse(
        Long taskId,
        Long brandId,
        Long ticketId,
        Long assignedUserId,
        Integer sortOrder,
        String taskName,
        String taskResult,
        String status,
        Instant completedAt
) {
    public static TaskResponse from(MaintenanceTask task) {
        return new TaskResponse(
                task.getTaskId(),
                task.getBrandId(),
                task.getTicketId(),
                task.getAssignedUserId(),
                task.getSortOrder(),
                task.getTaskName(),
                task.getTaskResult(),
                task.getStatus(),
                task.getCompletedAt()
        );
    }
}
