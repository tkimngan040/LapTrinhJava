package vn.edu.uth.scentstation.domain.alert.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.alert.entity.TelemetryReading;

import java.util.List;
import java.util.Optional;

public interface TelemetryReadingRepository extends JpaRepository<TelemetryReading, Long> {

    Optional<TelemetryReading> findByMachineIdAndReadingReference(Long machineId, String readingReference);

    List<TelemetryReading> findByMachineIdOrderByOccurredAtDesc(Long machineId);

    List<TelemetryReading> findTop2ByMachineIdAndSlotIdOrderByOccurredAtDescReadingIdDesc(
            Long machineId,
            Long slotId
    );
}
