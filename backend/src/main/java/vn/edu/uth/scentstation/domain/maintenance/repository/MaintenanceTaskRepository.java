package vn.edu.uth.scentstation.domain.maintenance.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTask;

import java.util.List;

public interface MaintenanceTaskRepository extends JpaRepository<MaintenanceTask, Long> {

    List<MaintenanceTask> findByTicketIdOrderBySortOrderAsc(Long ticketId);
}
