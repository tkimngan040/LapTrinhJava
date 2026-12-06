package vn.edu.uth.scentstation.domain.inventory.dto;

import jakarta.validation.constraints.Size;

public record RecordMovementRequest(
        Integer deltaMl,
        @Size(max = 300) String reason,
        String status
) {
}
