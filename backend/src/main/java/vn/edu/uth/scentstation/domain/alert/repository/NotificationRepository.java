package vn.edu.uth.scentstation.domain.alert.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.alert.entity.Notification;

import java.util.List;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findByUserIdAndStatusOrderByCreatedAtDesc(Long userId, String status);

    List<Notification> findByUserIdOrderByCreatedAtDesc(Long userId);

    List<Notification> findByBrandIdOrderByCreatedAtDesc(Long brandId);

    List<Notification> findAllByOrderByCreatedAtDesc();
}
