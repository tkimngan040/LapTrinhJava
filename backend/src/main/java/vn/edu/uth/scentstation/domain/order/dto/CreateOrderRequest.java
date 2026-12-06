package vn.edu.uth.scentstation.domain.order.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateOrderRequest(
        @NotBlank(message = "deviceId is required")
        String deviceId,

        @NotNull(message = "slotId is required")
        Long slotId
) {
}
