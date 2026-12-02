package vn.edu.uth.scentstation.domain.order;

import java.math.BigDecimal;

/**
 * The refund contract used by the order-review path (L7).
 *
 * <p>Separate from {@link RefundGateway}, which the refund-workflow path uses
 * and which hands the gateway a stored refund row. This one is called before
 * any row exists and reports the outcome back as a {@link RefundStatus}.
 */
public interface PaymentRefundGateway {

    RefundStatus submit(
            String refundReference, String provider, String providerReference, BigDecimal amount);
}
