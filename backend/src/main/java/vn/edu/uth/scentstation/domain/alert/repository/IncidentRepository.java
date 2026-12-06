package vn.edu.uth.scentstation.domain.alert.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.alert.entity.Incident;

import java.util.List;

public interface IncidentRepository extends JpaRepository<Incident, Long> {

    List<Incident> findByMachineId(Long machineId);

    List<Incident> findByOrderId(Long orderId);

    List<Incident> findByBrandIdOrderByCreatedAtDesc(Long brandId);

    List<Incident> findAllByOrderByCreatedAtDesc();
}
