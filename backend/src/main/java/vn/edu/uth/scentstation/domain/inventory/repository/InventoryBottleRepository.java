package vn.edu.uth.scentstation.domain.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBottle;

import java.util.List;
import java.util.Optional;

public interface InventoryBottleRepository extends JpaRepository<InventoryBottle, Long> {

    Optional<InventoryBottle> findByBottleCode(String bottleCode);

    Optional<InventoryBottle> findBySlotId(Long slotId);

    List<InventoryBottle> findByBrandId(Long brandId);

    List<InventoryBottle> findByBrandIdOrderByBottleIdDesc(Long brandId);

    List<InventoryBottle> findAllByOrderByBottleIdDesc();

    List<InventoryBottle> findBySlotIdIn(List<Long> slotIds);
}
