package vn.edu.uth.scentstation.domain.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBatch;

import java.util.List;
import java.util.Optional;

public interface InventoryBatchRepository extends JpaRepository<InventoryBatch, Long> {

    List<InventoryBatch> findByBrandId(Long brandId);

    List<InventoryBatch> findByBrandIdOrderByReceivedDateDescBatchIdDesc(Long brandId);

    List<InventoryBatch> findAllByOrderByReceivedDateDescBatchIdDesc();

    Optional<InventoryBatch> findByBrandIdAndBatchNumber(Long brandId, String batchNumber);
}
