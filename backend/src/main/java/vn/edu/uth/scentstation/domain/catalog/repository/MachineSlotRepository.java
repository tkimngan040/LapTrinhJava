package vn.edu.uth.scentstation.domain.catalog.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;

import java.util.List;
import java.util.Optional;

public interface MachineSlotRepository extends JpaRepository<MachineSlot, Long> {

    List<MachineSlot> findByMachineIdOrderBySlotNumberAsc(Long machineId);

    Optional<MachineSlot> findByMachineIdAndSlotNumber(Long machineId, Integer slotNumber);

    Optional<MachineSlot> findBySlotIdAndMachineId(Long slotId, Long machineId);
}
