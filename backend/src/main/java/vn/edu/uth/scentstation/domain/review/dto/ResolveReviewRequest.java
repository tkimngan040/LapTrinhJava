package vn.edu.uth.scentstation.domain.review.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ResolveReviewRequest(
        @NotBlank(message = "decision is required (DISPENSED or FAILED)")
        String decision,

        @NotBlank(message = "evidence is required")
        @Size(max = 1000, message = "evidence must be at most 1000 characters")
        String evidence,

        @NotBlank(message = "note is required")
        @Size(max = 400, message = "note must be at most 400 characters")
        String note
) {
}
