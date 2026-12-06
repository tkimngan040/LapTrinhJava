package vn.edu.uth.scentstation.domain.catalog.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;

import java.util.List;
import java.util.Optional;

public interface MachineRepository extends JpaRepository<Machine, Long> {

    List<Machine> findByBrandId(Long brandId);

    Optional<Machine> findByDeviceId(String deviceId);

    Optional<Machine> findBySerialNumber(String serialNumber);
}
