package vn.edu.uth.scentstation.domain.alert.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.alert.entity.Alert;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface AlertRepository extends JpaRepository<Alert, Long> {

    List<Alert> findByBrandIdOrderByCreatedAtDesc(Long brandId);

    List<Alert> findAllByOrderByCreatedAtDesc();

    List<Alert> findByMachineIdOrderByCreatedAtDesc(Long machineId);

    Optional<Alert> findByIncidentKeyAndStatusNot(String incidentKey, String status);

    Optional<Alert> findByIncidentKey(String incidentKey);

    List<Alert> findBySeverityAndStatusNotAndConditionActiveTrueAndCreatedAtBefore(
            String severity,
            String status,
            Instant createdAt
    );
}
