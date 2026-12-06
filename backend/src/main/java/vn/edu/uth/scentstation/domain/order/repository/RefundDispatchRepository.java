package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.order.entity.RefundDispatch;

import java.util.List;
import java.util.Optional;

public interface RefundDispatchRepository extends JpaRepository<RefundDispatch, Long> {

    Optional<RefundDispatch> findByRefundIdAndAttempt(Long refundId, Integer attempt);

    List<RefundDispatch> findByStatus(String status);
}
