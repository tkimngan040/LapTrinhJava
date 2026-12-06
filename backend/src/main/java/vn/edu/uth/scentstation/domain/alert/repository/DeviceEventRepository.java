package vn.edu.uth.scentstation.domain.alert.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.alert.entity.DeviceEvent;

import java.util.List;
import java.util.Optional;

public interface DeviceEventRepository extends JpaRepository<DeviceEvent, Long> {

    Optional<DeviceEvent> findByEventReference(String eventReference);

    List<DeviceEvent> findByMachineIdOrderByOccurredAtDesc(Long machineId);
}
