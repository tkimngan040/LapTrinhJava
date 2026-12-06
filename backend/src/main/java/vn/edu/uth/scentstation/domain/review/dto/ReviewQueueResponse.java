package vn.edu.uth.scentstation.domain.review.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record ReviewQueueResponse(
        Long orderId,
        Long brandId,
        Long machineId,
        Long slotId,
        Long productId,
        String status,
        BigDecimal priceSnapshot,
        String currency,
        String paymentRef,
        String failureReason,
        String reviewNote,
        Instant createdAt,
        Long reviewId,
        String reviewDecision,
        String reviewEvidence,
        Instant reviewedAt,
        Long refundId,
        String refundStatus
) {
}
