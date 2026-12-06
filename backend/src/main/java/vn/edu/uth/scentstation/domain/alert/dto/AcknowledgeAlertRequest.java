package vn.edu.uth.scentstation.domain.alert.dto;

import jakarta.validation.constraints.Size;

public record AcknowledgeAlertRequest(
        @Size(max = 1000) String note,
        Long assignedTo,
        @Size(max = 1000) String resolution,
        @Size(max = 1000) String reason
) {
}
