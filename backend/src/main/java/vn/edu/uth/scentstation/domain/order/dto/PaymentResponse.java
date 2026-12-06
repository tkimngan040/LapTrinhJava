package vn.edu.uth.scentstation.domain.order.dto;

import vn.edu.uth.scentstation.domain.order.entity.Payment;

import java.math.BigDecimal;
import java.time.Instant;

public record PaymentResponse(
        Long paymentId,
        Long brandId,
        Long orderId,
        String providerReference,
        String paymentMethod,
        BigDecimal amount,
        String currency,
        String status,
        Instant paidAt,
        Instant createdAt
) {

    public static PaymentResponse from(Payment payment) {
        return new PaymentResponse(
                payment.getPaymentId(),
                payment.getBrandId(),
                payment.getOrderId(),
                payment.getProviderReference(),
                payment.getPaymentMethod(),
                payment.getAmount(),
                payment.getCurrency(),
                payment.getStatus(),
                payment.getPaidAt(),
                payment.getCreatedAt()
        );
    }
}
