package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.repository.Repository;
import vn.edu.uth.scentstation.domain.order.entity.OrderStatusEvent;

import java.util.List;
import java.util.Optional;

public interface OrderStatusEventRepository extends Repository<OrderStatusEvent, Long> {

    Optional<OrderStatusEvent> findById(Long id);

    List<OrderStatusEvent> findByOrderIdOrderByOccurredAtAsc(Long orderId);
}
