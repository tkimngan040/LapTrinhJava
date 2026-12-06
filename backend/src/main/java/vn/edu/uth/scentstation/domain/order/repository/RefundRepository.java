package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.order.entity.Refund;

import java.util.List;
import java.util.Optional;

public interface RefundRepository extends JpaRepository<Refund, Long> {

    Optional<Refund> findByOrderId(Long orderId);

    Optional<Refund> findByPaymentId(Long paymentId);

    Optional<Refund> findByRefundReference(String refundReference);

    Optional<Refund> findByBrandIdAndRequestKey(Long brandId, String requestKey);

    List<Refund> findByBrandIdOrderByCreatedAtDesc(Long brandId);
}
