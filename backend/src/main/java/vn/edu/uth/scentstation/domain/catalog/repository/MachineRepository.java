package vn.edu.uth.scentstation.domain.catalog.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface MachineRepository extends JpaRepository<Machine, Long> {

    List<Machine> findByBrandId(Long brandId);

    List<Machine> findByBrandIdOrderByMachineIdAsc(Long brandId);

    List<Machine> findAllByOrderByMachineIdAsc();

    Optional<Machine> findByDeviceId(String deviceId);

    Optional<Machine> findBySerialNumber(String serialNumber);

    boolean existsBySerialNumber(String serialNumber);

    boolean existsByDeviceId(String deviceId);

    List<Machine> findByConnectivityStatusInAndLastSeenAtBefore(Collection<String> statuses, Instant cutoff);
}
