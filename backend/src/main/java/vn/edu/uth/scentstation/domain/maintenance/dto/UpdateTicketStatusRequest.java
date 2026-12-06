package vn.edu.uth.scentstation.domain.maintenance.dto;

import jakarta.validation.constraints.Size;

public record UpdateTicketStatusRequest(
        String status,
        Long assignedTo,
        @Size(max = 1000) String repairResult,
        String correctiveAction,
        Long slotId,
        @Size(max = 1000) String note
) {
}
