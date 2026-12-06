package vn.edu.uth.scentstation.domain.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryMovement;

import java.util.List;

public interface InventoryMovementRepository extends JpaRepository<InventoryMovement, Long> {

    List<InventoryMovement> findByBottleIdOrderByCreatedAtDesc(Long bottleId);

    List<InventoryMovement> findByBrandIdOrderByCreatedAtDesc(Long brandId);

    List<InventoryMovement> findAllByOrderByCreatedAtDesc();

    boolean existsByCommandId(Long commandId);
}
