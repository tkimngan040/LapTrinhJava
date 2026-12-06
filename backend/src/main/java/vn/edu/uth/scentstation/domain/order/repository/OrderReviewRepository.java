package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.repository.Repository;
import vn.edu.uth.scentstation.domain.order.entity.OrderReview;

import java.util.List;
import java.util.Optional;

public interface OrderReviewRepository extends Repository<OrderReview, Long> {

    OrderReview save(OrderReview review);

    Optional<OrderReview> findById(Long id);

    Optional<OrderReview> findByOrderId(Long orderId);

    List<OrderReview> findByOrderIdOrderByReviewedAtAsc(Long orderId);
}
