package vn.edu.uth.scentstation.domain.review.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RefundRequest(
        @Size(max = 80, message = "requestKey must be at most 80 characters")
        String requestKey,

        @Size(max = 40, message = "provider must be at most 40 characters")
        String provider,

        @NotBlank(message = "reason is required")
        @Size(max = 1000, message = "reason must be at most 1000 characters")
        String reason
) {
}
