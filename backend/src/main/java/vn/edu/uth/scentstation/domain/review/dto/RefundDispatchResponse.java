package vn.edu.uth.scentstation.domain.review.dto;

import java.time.Instant;

public record RefundDispatchResponse(
        Long id,
        Long refundId,
        Integer attempt,
        String status,
        Instant deliveredAt
) {
}
