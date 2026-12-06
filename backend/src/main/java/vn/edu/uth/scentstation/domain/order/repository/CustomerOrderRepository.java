package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;

import java.util.List;
import java.util.Optional;

public interface CustomerOrderRepository extends JpaRepository<CustomerOrder, Long> {

    Optional<CustomerOrder> findByPaymentRef(String paymentRef);

    List<CustomerOrder> findByBrandIdOrderByCreatedAtDesc(Long brandId);

    List<CustomerOrder> findByStatus(String status);
}
