package vn.edu.uth.scentstation.domain.review.dto;

import java.time.Instant;
import java.util.List;

public record RefundResponse(
        Long id,
        Long brandId,
        Long orderId,
        Long paymentId,
        String refundReference,
        String requestKey,
        String provider,
        Long amount,
        String currency,
        String status,
        String reason,
        Long requestedBy,
        Integer attempt,
        String providerReference,
        String resultCode,
        Instant completedAt,
        Instant createdAt,
        Instant updatedAt,
        List<RefundDispatchResponse> dispatches
) {
}
