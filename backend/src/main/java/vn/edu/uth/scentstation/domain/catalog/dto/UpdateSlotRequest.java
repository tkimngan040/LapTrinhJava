package vn.edu.uth.scentstation.domain.catalog.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;

import java.math.BigDecimal;

public record UpdateSlotRequest(
        Long productId,
        @DecimalMin(value = "0.00", message = "Slot price must be >= 0")
        BigDecimal price,
        @DecimalMin(value = "0.00", message = "Low stock threshold must be >= 0")
        BigDecimal lowStockThreshold,
        @Min(value = 1, message = "Spray duration must be at least 1 ms")
        Integer sprayDurationMs,
        String status
) {
}
