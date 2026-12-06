package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface CustomerOrderRepository extends JpaRepository<CustomerOrder, Long> {

    Optional<CustomerOrder> findByPaymentRef(String paymentRef);

    List<CustomerOrder> findAllByOrderByCreatedAtDesc();

    List<CustomerOrder> findByBrandIdOrderByCreatedAtDesc(Long brandId);

    List<CustomerOrder> findByBrandIdAndStatusOrderByCreatedAtDesc(Long brandId, String status);

    List<CustomerOrder> findByStatusOrderByCreatedAtDesc(String status);

    List<CustomerOrder> findByStatus(String status);

    List<CustomerOrder> findByStatusAndExpiresAtBefore(String status, Instant cutoff);
}
