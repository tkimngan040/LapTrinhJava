package vn.edu.uth.scentstation.domain.maintenance.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public record CreateTicketRequest(
        @NotNull Long machineId,
        Long alertId,
        Long assignedTo,
        @NotBlank @Size(max = 160) String title,
        @Size(max = 100) String category,
        String priority,
        String severity,
        String description,
        Instant dueAt,
        List<String> tasks
) {
}
