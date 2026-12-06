package vn.edu.uth.scentstation.domain.order.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record PaymentCallbackRequest(
        @NotBlank(message = "providerReference is required")
        String providerReference,

        @NotBlank(message = "paymentRef is required")
        String paymentRef,

        @NotBlank(message = "paymentMethod is required")
        String paymentMethod,

        @NotNull(message = "amount is required")
        @DecimalMin(value = "0.00", message = "amount must be non-negative")
        BigDecimal amount,

        @NotBlank(message = "currency is required")
        String currency,

        @NotBlank(message = "status is required")
        String status,

        @NotBlank(message = "signature is required")
        String signature
) {
}
