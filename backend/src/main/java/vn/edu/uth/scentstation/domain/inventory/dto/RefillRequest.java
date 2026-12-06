package vn.edu.uth.scentstation.domain.inventory.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record RefillRequest(
        Long bottleId,
        @Min(1) Integer addedMl,
        @Size(max = 300) String reason
) {
}
