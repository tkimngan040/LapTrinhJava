package vn.edu.uth.scentstation.domain.maintenance.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTicket;

import java.util.List;

public interface MaintenanceTicketRepository extends JpaRepository<MaintenanceTicket, Long> {

    List<MaintenanceTicket> findByBrandIdOrderByCreatedAtDesc(Long brandId);

    List<MaintenanceTicket> findAllByOrderByCreatedAtDesc();

    List<MaintenanceTicket> findByMachineIdAndStatusNot(Long machineId, String status);
}
