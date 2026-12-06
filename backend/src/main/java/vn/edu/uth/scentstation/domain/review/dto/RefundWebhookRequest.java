package vn.edu.uth.scentstation.domain.review.dto;

import jakarta.validation.constraints.NotBlank;

public record RefundWebhookRequest(
        @NotBlank(message = "refundReference is required")
        String refundReference,

        @NotBlank(message = "status is required (SUCCEEDED or FAILED)")
        String status,

        String providerReference,
        String resultCode
) {
}
