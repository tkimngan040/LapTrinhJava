package vn.edu.uth.scentstation.domain.order.dto;

import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;

import java.math.BigDecimal;
import java.time.Instant;

public record OrderResponse(
        Long orderId,
        Long brandId,
        Long machineId,
        Long slotId,
        Long productId,
        String status,
        BigDecimal priceSnapshot,
        String currency,
        String paymentRef,
        String qrPayload,
        Instant expiresAt,
        String failureReason,
        String reviewNote,
        Instant createdAt
) {

    public static OrderResponse from(CustomerOrder order) {
        String amountText = order.getPriceSnapshot() != null
                ? order.getPriceSnapshot().toPlainString()
                : "0";
        String qrPayload = "SCENTPAY|" + order.getPaymentRef() + "|" + amountText + "|" + order.getCurrency();
        return new OrderResponse(
                order.getOrderId(),
                order.getBrandId(),
                order.getMachineId(),
                order.getSlotId(),
                order.getProductId(),
                order.getStatus(),
                order.getPriceSnapshot(),
                order.getCurrency(),
                order.getPaymentRef(),
                qrPayload,
                order.getExpiresAt(),
                order.getFailureReason(),
                order.getReviewNote(),
                order.getCreatedAt()
        );
    }
}
